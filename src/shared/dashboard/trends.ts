import { sort } from "remeda";

// What changed in search between two equal windows: queries (or pages) that
// are new, rising, falling or gone, and the ones sitting just off page one.
// Plain data in, plain data out.

export type TrendRow = {
  key: string;
  clicks: number;
  impressions: number;
  position: number;
};

export type TrendKind = "new" | "rising" | "falling" | "lost";

export type TrendItem = {
  key: string;
  kind: TrendKind;
  clicks: number;
  prevClicks: number;
  impressions: number;
  prevImpressions: number;
  position: number | null;
  prevPosition: number | null;
};

export type Trends = Record<TrendKind, TrendItem[]>;

type Options = {
  /** Fewest impressions for a query to count as "new" or "rising". */
  minImpressions?: number;
  /** Fewest clicks before a drop or loss is worth a mention. */
  minClicks?: number;
  limit?: number;
};

function item(kind: TrendKind, now: TrendRow | null, was: TrendRow | null) {
  const found = now ?? was;
  const out: TrendItem = {
    key: found?.key ?? "",
    kind,
    clicks: now?.clicks ?? 0,
    prevClicks: was?.clicks ?? 0,
    impressions: now?.impressions ?? 0,
    prevImpressions: was?.impressions ?? 0,
    position: now && now.impressions > 0 ? now.position : null,
    prevPosition: was && was.impressions > 0 ? was.position : null,
  };
  return out;
}

export function compareRows(
  current: TrendRow[],
  previous: TrendRow[],
  options: Options = {},
): Trends {
  const minImpressions = options.minImpressions ?? 30;
  const minClicks = options.minClicks ?? 5;
  const limit = options.limit ?? 8;
  const before = new Map(previous.map((row) => [row.key, row]));
  const after = new Map(current.map((row) => [row.key, row]));

  const fresh: TrendItem[] = [];
  const rising: TrendItem[] = [];
  const falling: TrendItem[] = [];
  const lost: TrendItem[] = [];

  for (const now of current) {
    const was = before.get(now.key) ?? null;
    if (!was || was.impressions === 0) {
      if (now.impressions >= minImpressions) {
        fresh.push(item("new", now, null));
      }
      continue;
    }
    const clicksUp = now.clicks - was.clicks;
    const impressionsUp = now.impressions - was.impressions;
    if (
      (now.impressions >= was.impressions * 1.5 &&
        impressionsUp >= minImpressions) ||
      (clicksUp >= 3 && now.clicks >= was.clicks * 1.5)
    ) {
      rising.push(item("rising", now, was));
    } else if (
      was.clicks >= minClicks &&
      now.clicks > 0 &&
      now.clicks <= was.clicks * 0.7
    ) {
      falling.push(item("falling", now, was));
    }
  }
  for (const was of previous) {
    const now = after.get(was.key);
    if (was.clicks >= minClicks && (!now || now.clicks === 0)) {
      lost.push(item("lost", now ?? null, was));
    }
  }

  return {
    new: sort(fresh, (a, b) => b.impressions - a.impressions).slice(0, limit),
    rising: sort(
      rising,
      (a, b) =>
        b.clicks - b.prevClicks - (a.clicks - a.prevClicks) ||
        b.impressions - b.prevImpressions - (a.impressions - a.prevImpressions),
    ).slice(0, limit),
    falling: sort(
      falling,
      (a, b) => b.prevClicks - b.clicks - (a.prevClicks - a.clicks),
    ).slice(0, limit),
    lost: sort(lost, (a, b) => b.prevClicks - a.prevClicks).slice(0, limit),
  };
}

export type Striking = TrendRow & { ctr: number };

/** Queries on page two, or the foot of page one, that people already see:
 *  the cheapest wins, since a small push moves them onto page one. */
export function strikingDistance(
  rows: TrendRow[],
  options: { minImpressions?: number; limit?: number } = {},
): Striking[] {
  const minImpressions = options.minImpressions ?? 100;
  const near = rows.filter(
    (row) =>
      row.position >= 7 &&
      row.position <= 20 &&
      row.impressions >= minImpressions,
  );
  return sort(near, (a, b) => b.impressions - a.impressions)
    .slice(0, options.limit ?? 8)
    .map((row) => ({
      ...row,
      ctr: row.impressions > 0 ? row.clicks / row.impressions : 0,
    }));
}
