import { sort } from "remeda";
import { z } from "zod";
import { PageSpeedRepository } from "@/server/features/pagespeed/repositories/PageSpeedRepository";
import { fetchPageSpeed, hasPageSpeedKey } from "@/server/lib/pagespeed";
import { asAppError } from "@/server/lib/errors";
import type { PageSpeedOpportunity } from "@/shared/pagespeed/rate";

// Each check is one outbound call that takes 10 to 40 seconds, and a browser
// request is cut off near 100, so one press checks a few pages at once.
const PAGES_PER_PRESS = 4;
const CANDIDATES = 500;
const HISTORY_ROWS = 1500;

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

async function checkUrl(projectId: string, url: string) {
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
}

async function checkNext(projectId: string) {
  const urls = await pickUrls(projectId);
  const results = await Promise.allSettled(
    urls.map((url) => checkUrl(projectId, url)),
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

// A scheduled round checks a few pages a tick, so a round of a few hundred
// pages takes hours, not minutes, and never trips Google's rate limit.
const PER_TICK = 3;

/** Every page worth testing, and the ones not tested since `since`. */
async function staleUrls(projectId: string, since: string) {
  const [domain, candidates, runs] = await Promise.all([
    PageSpeedRepository.getDomain(projectId),
    PageSpeedRepository.listCandidateUrls(projectId, CANDIDATES),
    PageSpeedRepository.listRuns(projectId, HISTORY_ROWS),
  ]);
  const home = domain
    ? [`https://${domain.replace(/^https?:\/\//, "").replace(/\/$/, "")}/`]
    : [];
  const lastChecked = new Map<string, string>();
  for (const run of runs) {
    if (run.strategy === "mobile" && !lastChecked.has(run.url)) {
      lastChecked.set(run.url, run.checkedAt);
    }
  }
  const all = [...new Set([...home, ...candidates.map((c) => c.url)])];
  return {
    all,
    waiting: all.filter((url) => (lastChecked.get(url) ?? "") < since),
  };
}

/** How far this round's PageSpeed testing has got. */
async function coverage(projectId: string, since: string) {
  const { all, waiting } = await staleUrls(projectId, since);
  return { total: all.length, tested: all.length - waiting.length };
}

/** Re-reads the next pages not checked since `since`, for the scheduled
 *  round. A page Google can't read is logged as an unscored run so the round
 *  moves on. Returns how many were tried and how many are still waiting, or
 *  null when Google's quota says stop for now. */
async function refreshStale(
  projectId: string,
  since: string,
): Promise<{ waiting: number; tried: number } | null> {
  const { waiting } = await staleUrls(projectId, since);
  const batch = waiting.slice(0, PER_TICK);
  let rateLimited = false;
  await Promise.all(
    batch.map(async (url) => {
      try {
        await checkUrl(projectId, url);
      } catch (error) {
        if (asAppError(error)?.code === "RATE_LIMITED") {
          rateLimited = true;
          return;
        }
        await PageSpeedRepository.insertRun({
          id: crypto.randomUUID(),
          projectId,
          url,
          strategy: "mobile",
          score: null,
          lcpMs: null,
          fcpMs: null,
          tbtMs: null,
          clsMilli: null,
          fieldLcpMs: null,
          fieldInpMs: null,
          fieldClsMilli: null,
          opportunities: "[]",
          checkedAt: new Date().toISOString(),
        });
      }
    }),
  );
  return rateLimited
    ? null
    : { waiting: waiting.length - batch.length, tried: batch.length };
}

export const PageSpeedService = {
  getOverview,
  checkNext,
  checkUrl,
  refreshStale,
  coverage,
};
