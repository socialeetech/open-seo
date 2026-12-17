import { sort } from "remeda";

export type DailyRow = {
  date: string;
  clicks: number;
  impressions: number;
  position: number;
};

export type PropertyTotals = {
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
};

/** Sum a property's daily rows. Position is impression-weighted, the same way
 *  Search Console averages it across a period. */
export function totalsFromDaily(rows: DailyRow[]): PropertyTotals {
  let clicks = 0;
  let impressions = 0;
  let weightedPosition = 0;
  for (const row of rows) {
    clicks += row.clicks;
    impressions += row.impressions;
    weightedPosition += row.position * row.impressions;
  }
  return {
    clicks,
    impressions,
    ctr: impressions > 0 ? clicks / impressions : 0,
    position: impressions > 0 ? weightedPosition / impressions : 0,
  };
}

/** Merge several properties' daily rows into one daily series, by date. */
export function mergeDaily(
  perProperty: DailyRow[][],
): Array<{ date: string; clicks: number; impressions: number }> {
  const byDate = new Map<string, { clicks: number; impressions: number }>();
  for (const rows of perProperty) {
    for (const row of rows) {
      const current = byDate.get(row.date) ?? { clicks: 0, impressions: 0 };
      current.clicks += row.clicks;
      current.impressions += row.impressions;
      byDate.set(row.date, current);
    }
  }
  return sort(
    [...byDate.entries()].map(([date, value]) => ({ date, ...value })),
    (a, b) => a.date.localeCompare(b.date),
  );
}

/** Combined totals across properties. Position is left out on purpose: an
 *  average rank across a website and a YouTube channel means nothing. */
export function combineTotals(
  all: PropertyTotals[],
): Pick<PropertyTotals, "clicks" | "impressions" | "ctr"> {
  const clicks = all.reduce((sum, item) => sum + item.clicks, 0);
  const impressions = all.reduce((sum, item) => sum + item.impressions, 0);
  return {
    clicks,
    impressions,
    ctr: impressions > 0 ? clicks / impressions : 0,
  };
}
