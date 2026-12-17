import { sort } from "remeda";
import { z } from "zod";
import { PageSpeedRepository } from "@/server/features/pagespeed/repositories/PageSpeedRepository";
import { fetchPageSpeed, hasPageSpeedKey } from "@/server/lib/pagespeed";
import { asAppError } from "@/server/lib/errors";
import type { PageSpeedOpportunity } from "@/shared/pagespeed/rate";

// Each check is one outbound call that takes 10 to 40 seconds, and a browser
// request is cut off near 100, so one press checks a few pages at once.
const PAGES_PER_PRESS = 4;
const CANDIDATES = 200;
const HISTORY_ROWS = 400;

export type PageSpeedPage = {
  url: string;
  score: number | null;
  lcpMs: number | null;
  clsMilli: number | null;
  tbtMs: number | null;
  fieldLcpMs: number | null;
  fieldInpMs: number | null;
  fieldClsMilli: number | null;
  opportunities: PageSpeedOpportunity[];
  checkedAt: string;
  /** Score the time before, to show direction. */
  previousScore: number | null;
};

const opportunitiesSchema = z.array(
  z.object({ title: z.string(), savingsMs: z.number() }),
);

function parseOpportunities(text: string): PageSpeedOpportunity[] {
  try {
    const parsed = opportunitiesSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

async function getOverview(projectId: string) {
  const [runs, keySet] = await Promise.all([
    PageSpeedRepository.listRuns(projectId, HISTORY_ROWS),
    hasPageSpeedKey(),
  ]);
  const byUrl = new Map<string, typeof runs>();
  for (const run of runs) {
    if (run.strategy !== "mobile") continue;
    byUrl.set(run.url, [...(byUrl.get(run.url) ?? []), run]);
  }
  const pages: PageSpeedPage[] = [...byUrl.values()].flatMap((history) => {
    const [latest, before] = history;
    if (!latest) return [];
    return [
      {
        url: latest.url,
        score: latest.score,
        lcpMs: latest.lcpMs,
        clsMilli: latest.clsMilli,
        tbtMs: latest.tbtMs,
        fieldLcpMs: latest.fieldLcpMs,
        fieldInpMs: latest.fieldInpMs,
        fieldClsMilli: latest.fieldClsMilli,
        opportunities: parseOpportunities(latest.opportunities),
        checkedAt: latest.checkedAt,
        previousScore: before?.score ?? null,
      },
    ];
  });
  return {
    keySet,
    pages: sort(pages, (a, b) => (a.score ?? 101) - (b.score ?? 101)),
  };
}

/** The homepage, then service pages, then posts; never-checked and oldest first. */
async function pickUrls(projectId: string): Promise<string[]> {
  const [domain, candidates, runs] = await Promise.all([
    PageSpeedRepository.getDomain(projectId),
    PageSpeedRepository.listCandidateUrls(projectId, CANDIDATES),
    PageSpeedRepository.listRuns(projectId, HISTORY_ROWS),
  ]);
  const ordered = [
    ...(domain
      ? [`https://${domain.replace(/^https?:\/\//, "").replace(/\/$/, "")}/`]
      : []),
    ...sort(
      candidates,
      (a, b) => Number(b.wpType === "pages") - Number(a.wpType === "pages"),
    ).map((c) => c.url),
  ];
  const lastChecked = new Map<string, string>();
  for (const run of runs) {
    if (run.strategy === "mobile" && !lastChecked.has(run.url)) {
      lastChecked.set(run.url, run.checkedAt);
    }
  }
  const unique = [...new Set(ordered)];
  // Stable: keeps the order above among ties.
  return sort(unique, (a, b) =>
    (lastChecked.get(a) ?? "").localeCompare(lastChecked.get(b) ?? ""),
  ).slice(0, PAGES_PER_PRESS);
}

async function checkNext(projectId: string) {
  const urls = await pickUrls(projectId);
  const results = await Promise.allSettled(
    urls.map(async (url) => {
      const reading = await fetchPageSpeed(url, "mobile");
      await PageSpeedRepository.insertRun({
        id: crypto.randomUUID(),
        projectId,
        url,
        strategy: "mobile",
        score: reading.score,
        lcpMs: reading.lcpMs,
        fcpMs: reading.fcpMs,
        tbtMs: reading.tbtMs,
        clsMilli: reading.clsMilli,
        fieldLcpMs: reading.fieldLcpMs,
        fieldInpMs: reading.fieldInpMs,
        fieldClsMilli: reading.fieldClsMilli,
        opportunities: JSON.stringify(reading.opportunities),
        checkedAt: new Date().toISOString(),
      });
    }),
  );
  const failed = results.flatMap((result) =>
    result.status === "rejected"
      ? [asAppError(result.reason)?.message ?? "A page could not be checked."]
      : [],
  );
  return {
    checked: results.length - failed.length,
    failed: failed.length,
    firstError: failed[0] ?? null,
  };
}

export const PageSpeedService = { getOverview, checkNext };
