import { sort } from "remeda";
import { GSC_DATA_LAG_DAYS } from "@/server/features/gsc/searchAnalytics";
import { GscService } from "@/server/features/gsc/services/GscService";
import { runPageReports } from "@/server/features/ga4/services/Ga4PageBatch";
import { isoFromGaDate } from "@/server/features/ga4/services/Ga4PageFilters";
import {
  HistoryRepository,
  type Ga4DayRow,
  type GscDayRow,
  type HistorySource,
} from "@/server/features/seo-lab/repositories/HistoryRepository";
import { normalizePageUrl } from "@/server/features/seo-lab/services/experimentReadout";
import {
  BACKFILL_DAYS,
  chunkDays,
  mergeGsc,
  nextRange,
  topPerDay,
  widen,
  type Range,
} from "@/shared/experiments/historyPlan";
import { addDays } from "@/shared/experiments/windows";

// Keeps a daily copy of Search Console and Analytics numbers per page. Readings
// of experiments, and "how much does this page normally swing", come from here
// so they never hang on what Google still serves or restates later.

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** The newest day both sources have settled. */
export function lastSettledDay(): string {
  return addDays(today(), -GSC_DATA_LAG_DAYS);
}

async function fetchGsc(projectId: string, range: Range) {
  const [pages, queries] = await Promise.all(
    (["page", "query"] as const).map((dimension) =>
      GscService.getPerformance({
        projectId,
        dimensions: ["date", dimension],
        startDate: range.start,
        endDate: range.end,
        rowLimit: 25_000,
        dataState: "final",
      }),
    ),
  );
  const toRows = (
    result: typeof pages,
    keyOf: (raw: string) => string,
  ): GscDayRow[] =>
    mergeGsc(
      result.rows.flatMap((row) => {
        const [day, raw] = row.keys ?? [];
        if (!day || !raw) return [];
        return [
          {
            day,
            key: keyOf(raw),
            clicks: row.clicks,
            impressions: row.impressions,
            position: row.position ?? 0,
          },
        ];
      }),
    );
  return {
    pages: topPerDay(
      toRows(pages, (raw) => normalizePageUrl(raw)),
      (r) => r.impressions,
    ),
    queries: topPerDay(
      toRows(queries, (raw) => raw.trim().toLowerCase()),
      (r) => r.impressions,
    ),
  };
}

async function fetchGa4(projectId: string, range: Range): Promise<Ga4DayRow[]> {
  const { results } = await runPageReports(projectId, range, [
    {
      dimensions: ["date", "hostName", "landingPage"],
      metrics: [
        "sessions",
        "engagedSessions",
        "keyEvents",
        "userEngagementDuration",
      ],
      limit: 25_000,
    },
  ]);
  const report = results[0];
  if (!report?.ok) {
    throw new Error(report?.message ?? "Analytics gave no report.");
  }
  const merged = new Map<string, Ga4DayRow>();
  for (const row of report.rows) {
    const day = isoFromGaDate(row.date ?? null);
    const host = String(row.hostName ?? "");
    const path = String(row.landingPage ?? "");
    if (!day || !host || !path.startsWith("/")) continue;
    const page = normalizePageUrl(`https://${host}${path}`);
    const id = `${day}\u0000${page}`;
    const found = merged.get(id) ?? {
      day,
      page,
      sessions: 0,
      engagedSessions: 0,
      keyEvents: 0,
      engagementSeconds: 0,
    };
    found.sessions += Number(row.sessions ?? 0);
    found.engagedSessions += Number(row.engagedSessions ?? 0);
    found.keyEvents += Number(row.keyEvents ?? 0);
    found.engagementSeconds += Number(row.userEngagementDuration ?? 0);
    merged.set(id, found);
  }
  return topPerDay([...merged.values()], (r) => r.sessions);
}

async function store(projectId: string, source: HistorySource, range: Range) {
  if (source === "gsc") {
    const { pages, queries } = await fetchGsc(projectId, range);
    await HistoryRepository.upsertGscPages(projectId, pages);
    await HistoryRepository.upsertGscQueries(projectId, queries);
  } else {
    await HistoryRepository.upsertGa4Pages(
      projectId,
      await fetchGa4(projectId, range),
    );
  }
}

/** Fetch and store one stretch for one project and source. */
async function syncOne(projectId: string, source: HistorySource) {
  const state = await HistoryRepository.getState(projectId, source);
  const range = nextRange(state, source, lastSettledDay());
  if (!range) return { done: true as const };
  try {
    await store(projectId, source, range);
    await HistoryRepository.saveState({
      projectId,
      source,
      ...widen(state, range),
      lastError: null,
    });
    return { done: false as const, range };
  } catch (error) {
    await HistoryRepository.saveState({
      projectId,
      source,
      oldestDay: state?.oldestDay ?? null,
      newestDay: state?.newestDay ?? null,
      lastError:
        error instanceof Error ? error.message.slice(0, 300) : "Failed",
    });
    throw error;
  }
}

/** From the scheduler: one stretch for the project and source that has waited
 *  longest. A small bite each tick keeps every run inside the Worker's limits. */
async function syncNext() {
  const last = lastSettledDay();
  const work = (await HistoryRepository.listWork()).filter(
    (item) => nextRange(item.state, item.source, last) !== null,
  );
  const [next] = sort(work, (a, b) =>
    (a.state?.lastRunAt ?? "").localeCompare(b.state?.lastRunAt ?? ""),
  );
  if (!next) return null;
  try {
    await syncOne(next.projectId, next.source);
  } catch (error) {
    console.error(
      "[cron] History sync failed:",
      next.projectId,
      next.source,
      error,
    );
  }
  return { projectId: next.projectId, source: next.source };
}

/** Make sure the days an experiment reads are stored, filling gaps on demand
 *  (a few stretches at most, so a page view stays inside the Worker's limits).
 *  Returns whether the whole range is now there. */
async function ensureRange(
  projectId: string,
  source: HistorySource,
  range: Range,
  maxStretches = 3,
): Promise<boolean> {
  const need = { start: range.start, end: range.end };
  const size = chunkDays(source);
  for (let i = 0; i < maxStretches; i += 1) {
    const state = await HistoryRepository.getState(projectId, source);
    let gap: Range | null = null;
    if (!state?.oldestDay || !state.newestDay) {
      gap = { start: need.start, end: need.end };
    } else if (need.start < state.oldestDay) {
      gap = { start: need.start, end: addDays(state.oldestDay, -1) };
    } else if (need.end > state.newestDay) {
      gap = { start: addDays(state.newestDay, 1), end: need.end };
    }
    if (!gap) return true;
    // Fill the part nearest the data already held, so the store stays one
    // unbroken stretch of days.
    const piece: Range =
      state?.oldestDay && gap.end < state.oldestDay
        ? {
            start:
              gap.start > addDays(gap.end, -(size - 1))
                ? gap.start
                : addDays(gap.end, -(size - 1)),
            end: gap.end,
          }
        : {
            start: gap.start,
            end:
              addDays(gap.start, size - 1) < gap.end
                ? addDays(gap.start, size - 1)
                : gap.end,
          };
    await store(projectId, source, piece);
    await HistoryRepository.saveState({
      projectId,
      source,
      ...widen(state, piece),
      lastError: null,
    });
  }
  const state = await HistoryRepository.getState(projectId, source);
  return Boolean(
    state?.oldestDay &&
    state.newestDay &&
    state.oldestDay <= need.start &&
    state.newestDay >= need.end,
  );
}

type StoredState =
  | {
      oldestDay: string | null;
      newestDay: string | null;
      lastRunAt: string | Date | number | null;
      lastError: string | null;
    }
  | null
  | undefined;

const viewState = (s: StoredState) => ({
  oldestDay: s?.oldestDay ?? null,
  newestDay: s?.newestDay ?? null,
  lastRunAt: s?.lastRunAt ?? null,
  lastError: s?.lastError ?? null,
});

async function status(projectId: string) {
  const [gsc, ga4] = await Promise.all([
    HistoryRepository.getState(projectId, "gsc"),
    HistoryRepository.getState(projectId, "ga4"),
  ]);
  return {
    gsc: viewState(gsc),
    ga4: viewState(ga4),
    targetDays: BACKFILL_DAYS,
  };
}

export const HistoryService = { syncNext, syncOne, ensureRange, status };
