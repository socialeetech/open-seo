import { sort } from "remeda";
import type { GscPerformanceFilter } from "@/server/features/gsc/searchAnalytics";
import { GscService } from "@/server/features/gsc/services/GscService";
import { normalizePageUrl } from "@/server/features/seo-lab/services/experimentReadout";
import { BASELINE_DAYS, DROP_DAYS } from "@/shared/drop-watch/detect";

// Google's own numbers for one search or page, to confirm a fall seen in the
// stored history and to find what is behind it. Free.

/** Search Console's own days, split by page or by search. */
export async function readSearchConsole(
  projectId: string,
  split: "query" | "page",
  filter: GscPerformanceFilter,
  range: { start: string; end: string },
) {
  const { rows } = await GscService.getPerformance({
    projectId,
    dimensions: ["date", split],
    filters: [filter],
    startDate: range.start,
    endDate: range.end,
    rowLimit: 25_000,
    dataState: "final",
  });
  return rows.flatMap((row) => {
    const [day, key] = row.keys ?? [];
    return day && key
      ? [
          {
            day,
            key,
            clicks: row.clicks,
            impressions: row.impressions,
            position: row.position ?? 0,
          },
        ]
      : [];
  });
}

/** Every day of one search or stored page key, split by the page shown. */
export async function readDays(
  projectId: string,
  kind: "query" | "page",
  name: string,
  range: { start: string; end: string },
) {
  const rows = await readSearchConsole(
    projectId,
    "page",
    {
      dimension: kind,
      operator: kind === "query" ? "equals" : "contains",
      expression: name,
    },
    range,
  );
  return kind === "query"
    ? rows
    : rows.filter((r) => normalizePageUrl(r.key) === name);
}
type SplitRow = Awaited<ReturnType<typeof readSearchConsole>>[number];

/** The key seen most often in the rows, by impressions. */
export function busiest(rows: SplitRow[]): string | null {
  const seen = new Map<string, number>();
  for (const r of rows) seen.set(r.key, (seen.get(r.key) ?? 0) + r.impressions);
  return sort([...seen], (a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

const MIN_USUAL_VIEWS = 30;
const STOPPED_SHARE = 0.1;
/** Below this the stopped searches don't explain the page's lost views. */
const MIN_SHARE_OF_LOSS = 0.25;

/**
 * What one page's searches did: those that lost the most clicks, and those it
 * no longer shows for. People don't stop searching for something overnight, so
 * a search that vanishes is a lost ranking even when the page's average
 * position, taken over the searches that are left, looks the same.
 */
export function queryLosses(rows: SplitRow[], firstDay: string) {
  const totals = new Map<
    string,
    { clicks: number; expected: number; views: number; usualViews: number }
  >();
  const scale = DROP_DAYS / BASELINE_DAYS;
  for (const r of rows) {
    const t = totals.get(r.key) ?? {
      clicks: 0,
      expected: 0,
      views: 0,
      usualViews: 0,
    };
    if (r.day >= firstDay) {
      t.clicks += r.clicks;
      t.views += r.impressions;
    } else {
      t.expected += r.clicks * scale;
      t.usualViews += r.impressions * scale;
    }
    totals.set(r.key, t);
  }
  const queries = [...totals].map(([query, t]) => ({ query, ...t }));
  const stopped = sort(
    queries.filter(
      (q) =>
        q.usualViews >= MIN_USUAL_VIEWS &&
        q.views <= q.usualViews * STOPPED_SHARE,
    ),
    (a, b) => b.usualViews - a.usualViews,
  );
  const lostViews = queries.reduce(
    (sum, q) => sum + Math.max(q.usualViews - q.views, 0),
    0,
  );
  const stoppedViews = stopped.reduce((sum, q) => sum + q.usualViews, 0);
  return {
    lostQueries: sort(
      queries.filter((q) => q.expected - q.clicks >= 1),
      (a, b) => b.expected - b.clicks - (a.expected - a.clicks),
    ).slice(0, 3),
    stoppedQueries:
      stoppedViews >= lostViews * MIN_SHARE_OF_LOSS
        ? stopped.slice(0, 3).map((q) => q.query)
        : [],
  };
}
