import { sort } from "remeda";
import { HistoryRepository } from "@/server/features/seo-lab/repositories/HistoryRepository";
import { WordpressRepository } from "@/server/features/seo-lab/repositories/WordpressRepository";
import { PageSpeedRepository } from "@/server/features/pagespeed/repositories/PageSpeedRepository";
import { lastSettledDay } from "@/server/features/seo-lab/services/HistoryService";
import { normalizePageUrl } from "@/server/features/seo-lab/services/experimentReadout";
import { parseStoredDetails } from "@/server/features/seo-lab/services/pageDetails";
import { addDays } from "@/shared/experiments/windows";
import type { PageScoreInput } from "@/shared/page-score/types";

// Gathers every number a page's score reads, from what OpenSEO already stores:
// the WordPress snapshot, daily Search Console and Analytics history, and the
// newest PageSpeed run. No outside calls, so it is safe to run from cron.

const WINDOW_DAYS = 28;
// Pages that Search Console shows but WordPress didn't list (other CMS, or a
// site with no WordPress link) are scored from the busiest ones.
const MAX_SEARCH_ONLY_PAGES = 300;
const SPEED_RUNS_READ = 600;

export type ScoredPage = { key: string; input: PageScoreInput };

function titleFromKey(key: string): string {
  const slash = key.indexOf("/");
  return slash === -1 ? key : key.slice(slash) || key;
}

export async function loadPageInputs(
  projectId: string,
  now: Date,
): Promise<ScoredPage[]> {
  const end = lastSettledDay();
  const start = addDays(end, -(WINDOW_DAYS - 1));
  const prevEnd = addDays(start, -1);
  const prevStart = addDays(prevEnd, -(WINDOW_DAYS - 1));

  const [wpRows, gscState, ga4State, runs] = await Promise.all([
    WordpressRepository.listAllPages(projectId),
    HistoryRepository.getState(projectId, "gsc"),
    HistoryRepository.getState(projectId, "ga4"),
    PageSpeedRepository.listRuns(projectId, SPEED_RUNS_READ),
  ]);
  const hasGsc = gscState?.newestDay != null;
  const hasGa4 = ga4State?.newestDay != null;
  const [gscNow, gscPrev, ga4Now] = await Promise.all([
    hasGsc ? HistoryRepository.gscPageTotals(projectId, start, end) : [],
    hasGsc
      ? HistoryRepository.gscPageTotals(projectId, prevStart, prevEnd)
      : [],
    hasGa4 ? HistoryRepository.ga4PageTotals(projectId, start, end) : [],
  ]);

  const searchNow = new Map(gscNow.map((r) => [r.page, r]));
  const searchPrev = new Map(gscPrev.map((r) => [r.page, r]));
  const analytics = new Map(ga4Now.map((r) => [r.page, r]));
  // Newest first, so the first mobile run seen for a page is its latest.
  const speed = new Map<string, (typeof runs)[number]>();
  for (const run of runs) {
    const key = normalizePageUrl(run.url);
    if (run.strategy === "mobile" && run.score !== null && !speed.has(key)) {
      speed.set(key, run);
    }
  }

  const shared = (
    key: string,
  ): Pick<PageScoreInput, "search" | "analytics" | "speed" | "now"> => {
    const current = searchNow.get(key);
    const impressions = Number(current?.impressions ?? 0);
    const run = speed.get(key);
    const visits = analytics.get(key);
    return {
      search: hasGsc
        ? {
            impressions,
            clicks: Number(current?.clicks ?? 0),
            position:
              impressions > 0
                ? Number(current?.positionWeight ?? 0) / impressions
                : null,
            previousImpressions: Number(searchPrev.get(key)?.impressions ?? 0),
          }
        : null,
      analytics: hasGa4
        ? {
            sessions: Number(visits?.sessions ?? 0),
            engagedSessions: Number(visits?.engaged ?? 0),
          }
        : null,
      speed: run
        ? {
            score: run.score,
            fieldLcpMs: run.fieldLcpMs,
            fieldInpMs: run.fieldInpMs,
            fieldClsMilli: run.fieldClsMilli,
          }
        : null,
      now,
    };
  };

  const pages: ScoredPage[] = wpRows.map((row) => {
    const key = normalizePageUrl(row.url);
    return {
      key,
      input: {
        url: row.url,
        wpType: row.wpType,
        title: row.title,
        metaTitle: row.metaTitle,
        metaDescription: row.metaDescription,
        wordCount: row.wordCount,
        modifiedAt: row.modifiedAt,
        details: parseStoredDetails(row.details),
        ...shared(key),
      },
    };
  });

  const known = new Set(pages.map((p) => p.key));
  const searchOnly = sort(
    gscNow.filter((r) => !known.has(r.page) && Number(r.impressions) > 0),
    (a, b) => Number(b.impressions) - Number(a.impressions),
  ).slice(0, MAX_SEARCH_ONLY_PAGES);
  for (const row of searchOnly) {
    pages.push({
      key: row.page,
      input: {
        url: `https://${row.page}`,
        wpType: null,
        title: titleFromKey(row.page),
        metaTitle: null,
        metaDescription: null,
        wordCount: null,
        modifiedAt: null,
        details: null,
        ...shared(row.page),
      },
    });
  }
  return pages;
}
