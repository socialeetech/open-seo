import { sort } from "remeda";
import { z } from "zod";

// Bing Webmaster Tools returns whole histories with no date filter and dates
// as "/Date(1399100400000-0700)/". Everything here turns that into the same
// "last N days against the N before" shape the Search Console panels use.

const DAY_MS = 86_400_000;

export function parseBingDate(value: string): number | null {
  const match = /\/Date\((-?\d+)/.exec(value);
  return match?.[1] ? Number(match[1]) : null;
}

const trafficSchema = z.object({
  d: z.array(
    z.object({
      Clicks: z.number(),
      Impressions: z.number(),
      Date: z.string(),
    }),
  ),
});
const statsSchema = z.object({
  d: z.array(
    z.object({
      Query: z.string(),
      Clicks: z.number(),
      Impressions: z.number(),
      AvgImpressionPosition: z.number().optional(),
      Date: z.string(),
    }),
  ),
});

export type BingTotals = { clicks: number; impressions: number };
export type BingRow = {
  label: string;
  clicks: number;
  impressions: number;
  position: number | null;
};
export type BingSummary = {
  days: number;
  current: BingTotals;
  previous: BingTotals;
  queries: BingRow[];
  pages: BingRow[];
};

function windowOf(now: number, days: number) {
  return {
    currentStart: now - days * DAY_MS,
    previousStart: now - 2 * days * DAY_MS,
  };
}

function totals(
  rows: Array<{ at: number; clicks: number; impressions: number }>,
  from: number,
  to: number,
): BingTotals {
  return rows
    .filter((r) => r.at >= from && r.at < to)
    .reduce(
      (sum, r) => ({
        clicks: sum.clicks + r.clicks,
        impressions: sum.impressions + r.impressions,
      }),
      { clicks: 0, impressions: 0 },
    );
}

function rollUp(raw: unknown, from: number, limit: number): BingRow[] {
  const parsed = statsSchema.safeParse(raw);
  if (!parsed.success) return [];
  const byLabel = new Map<
    string,
    { clicks: number; impressions: number; weighted: number }
  >();
  for (const row of parsed.data.d) {
    const at = parseBingDate(row.Date);
    if (at === null || at < from) continue;
    const held = byLabel.get(row.Query) ?? {
      clicks: 0,
      impressions: 0,
      weighted: 0,
    };
    held.clicks += row.Clicks;
    held.impressions += row.Impressions;
    held.weighted += (row.AvgImpressionPosition ?? 0) * row.Impressions;
    byLabel.set(row.Query, held);
  }
  return sort(
    [...byLabel].map(([label, v]) => ({
      label,
      clicks: v.clicks,
      impressions: v.impressions,
      position:
        v.impressions > 0 && v.weighted > 0
          ? Math.round((v.weighted / v.impressions) * 10) / 10
          : null,
    })),
    (a, b) => b.clicks - a.clicks || b.impressions - a.impressions,
  ).slice(0, limit);
}

export function summarizeBing(input: {
  traffic: unknown;
  queries: unknown;
  pages: unknown;
  now: number;
  days: number;
  /** Rows kept per list. The dashboard shows 10; agents ask for more. */
  limit?: number;
}): BingSummary {
  const { currentStart, previousStart } = windowOf(input.now, input.days);
  const traffic = trafficSchema.safeParse(input.traffic);
  const daily = traffic.success
    ? traffic.data.d.flatMap((row) => {
        const at = parseBingDate(row.Date);
        return at === null
          ? []
          : [{ at, clicks: row.Clicks, impressions: row.Impressions }];
      })
    : [];
  return {
    days: input.days,
    current: totals(daily, currentStart, input.now + DAY_MS),
    previous: totals(daily, previousStart, currentStart),
    queries: rollUp(input.queries, currentStart, input.limit ?? 10),
    pages: rollUp(input.pages, currentStart, input.limit ?? 10),
  };
}

/** Bing's daily clicks and impressions as YYYY-MM-DD points. */
export function bingDailyPoints(raw: unknown): Array<{
  date: string;
  clicks: number;
  impressions: number;
}> {
  const parsed = trafficSchema.safeParse(raw);
  if (!parsed.success) return [];
  return parsed.data.d.flatMap((row) => {
    const at = parseBingDate(row.Date);
    return at === null
      ? []
      : [
          {
            date: new Date(at).toISOString().slice(0, 10),
            clicks: row.Clicks,
            impressions: row.Impressions,
          },
        ];
  });
}
