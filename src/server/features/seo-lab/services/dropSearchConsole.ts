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

export function lostQueries(rows: SplitRow[], firstDay: string) {
  const totals = new Map<string, { clicks: number; expected: number }>();
  for (const r of rows) {
    const t = totals.get(r.key) ?? { clicks: 0, expected: 0 };
    if (r.day >= firstDay) t.clicks += r.clicks;
    else t.expected += (r.clicks * DROP_DAYS) / BASELINE_DAYS;
    totals.set(r.key, t);
  }
  return sort(
    [...totals]
      .map(([query, t]) => ({ query, ...t }))
      .filter((q) => q.expected - q.clicks >= 1),
    (a, b) => b.expected - b.clicks - (a.expected - a.clicks),
  ).slice(0, 3);
}
