import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { rankCheckRuns, rankSerpResults } from "@/db/schema";
import { runBatch } from "@/db/runBatch";

// One keyword's top 10 is a single insert of at most 10 rows (7 bound values
// each), which stays under D1's 100-value limit. 25 keywords per batch keeps
// each batch to 50 statements.
const KEYWORDS_PER_BATCH = 25;

type SerpResultInput = {
  keywordId: string;
  device: "desktop" | "mobile";
  topResults: Array<{
    rank: number;
    domain: string;
    url: string;
    title: string | null;
  }>;
};

/**
 * Replace the saved top 10 of each keyword/device pair with what this check
 * saw. Old rows are deleted first so a SERP that now has fewer results doesn't
 * keep stale ones.
 */
export async function replaceSerpResults(
  runId: string,
  results: SerpResultInput[],
) {
  if (results.length === 0) return;
  const run = await db
    .select({ configId: rankCheckRuns.configId })
    .from(rankCheckRuns)
    .where(eq(rankCheckRuns.id, runId))
    .limit(1);
  const configId = run[0]?.configId;
  if (!configId) return;

  for (let i = 0; i < results.length; i += KEYWORDS_PER_BATCH) {
    const chunk = results.slice(i, i + KEYWORDS_PER_BATCH);
    await runBatch((tx) =>
      chunk.flatMap((result) => {
        const del = tx
          .delete(rankSerpResults)
          .where(
            and(
              eq(rankSerpResults.trackingKeywordId, result.keywordId),
              eq(rankSerpResults.device, result.device),
            ),
          );
        if (result.topResults.length === 0) return [del];
        return [
          del,
          tx.insert(rankSerpResults).values(
            result.topResults.map((row) => ({
              configId,
              trackingKeywordId: result.keywordId,
              device: result.device,
              rank: row.rank,
              domain: row.domain,
              url: row.url,
              title: row.title,
            })),
          ),
        ];
      }),
    );
  }
}

/** Every saved top-10 row for these trackers. */
export async function getSerpResultsForConfigs(configIds: string[]) {
  if (configIds.length === 0) return [];
  return db
    .select({
      configId: rankSerpResults.configId,
      trackingKeywordId: rankSerpResults.trackingKeywordId,
      device: rankSerpResults.device,
      rank: rankSerpResults.rank,
      domain: rankSerpResults.domain,
      url: rankSerpResults.url,
      title: rankSerpResults.title,
      checkedAt: rankSerpResults.checkedAt,
    })
    .from(rankSerpResults)
    .where(inArray(rankSerpResults.configId, configIds));
}

/** The saved top 10 of one keyword on one device, best first. */
export async function getSerpResultsForKeyword(
  configId: string,
  trackingKeywordId: string,
  device: "desktop" | "mobile",
) {
  return db
    .select({
      rank: rankSerpResults.rank,
      domain: rankSerpResults.domain,
      url: rankSerpResults.url,
      title: rankSerpResults.title,
      checkedAt: rankSerpResults.checkedAt,
    })
    .from(rankSerpResults)
    .where(
      and(
        eq(rankSerpResults.configId, configId),
        eq(rankSerpResults.trackingKeywordId, trackingKeywordId),
        eq(rankSerpResults.device, device),
      ),
    )
    .orderBy(rankSerpResults.rank);
}
