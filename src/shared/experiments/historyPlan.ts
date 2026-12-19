import { sort } from "remeda";
import { addDays } from "./windows";

// Planning for the stored history: which stretch to fetch next, and how rows
// are trimmed and merged on the way in. Pure, so it can be tested.

export type HistorySource = "gsc" | "ga4";
export type Range = { start: string; end: string };

export type KeyedDay = {
  day: string;
  key: string;
  clicks: number;
  impressions: number;
  position: number;
};

/** How far back the first fill reaches. Enough for a 28-day test plus two
 *  quiet stretches to measure normal swings. */
export const BACKFILL_DAYS = 150;
const GSC_CHUNK_DAYS = 14;
const GA4_CHUNK_DAYS = 28;
// The busiest rows per day are kept; the long tail adds writes, not insight.
const ROWS_PER_DAY = 250;
const REFRESH_OVERLAP_DAYS = 2;

export function topPerDay<T extends { day: string }>(
  rows: T[],
  weight: (row: T) => number,
): T[] {
  const byDay = new Map<string, T[]>();
  for (const row of rows) {
    const list = byDay.get(row.day) ?? [];
    list.push(row);
    byDay.set(row.day, list);
  }
  const out: T[] = [];
  for (const list of byDay.values()) {
    out.push(
      ...sort(list, (a, b) => weight(b) - weight(a)).slice(0, ROWS_PER_DAY),
    );
  }
  return out;
}

/** Merge rows that normalize to the same key on the same day (a page with and
 *  without a trailing slash, say). Position stays impression-weighted. */
export function mergeGsc(rows: KeyedDay[]): KeyedDay[] {
  const merged = new Map<string, KeyedDay & { weight: number }>();
  for (const row of rows) {
    const id = `${row.day}\u0000${row.key}`;
    const found = merged.get(id);
    if (found) {
      found.clicks += row.clicks;
      found.impressions += row.impressions;
      found.weight += row.position * row.impressions;
    } else {
      merged.set(id, { ...row, weight: row.position * row.impressions });
    }
  }
  return [...merged.values()].map(({ weight, ...row }) => ({
    ...row,
    position: row.impressions > 0 ? weight / row.impressions : row.position,
  }));
}

export const chunkDays = (source: HistorySource) =>
  source === "gsc" ? GSC_CHUNK_DAYS : GA4_CHUNK_DAYS;

/** The next stretch worth fetching: new days first, then further back in time.
 *  null when the store is caught up and has reached its target depth. */
export function nextRange(
  state: { oldestDay: string | null; newestDay: string | null } | null,
  source: HistorySource,
  last: string,
): Range | null {
  const size = chunkDays(source);
  const target = addDays(last, -(BACKFILL_DAYS - 1));
  if (!state?.oldestDay || !state.newestDay) {
    return { start: addDays(last, -(size - 1)), end: last };
  }
  if (state.newestDay < last) {
    const start = addDays(state.newestDay, -REFRESH_OVERLAP_DAYS);
    const end = addDays(start, size - 1);
    return { start, end: end < last ? end : last };
  }
  if (state.oldestDay > target) {
    const end = addDays(state.oldestDay, -1);
    const start = addDays(end, -(size - 1));
    return { start: start > target ? start : target, end };
  }
  return null;
}

export function widen(
  state: { oldestDay: string | null; newestDay: string | null } | null,
  range: Range,
) {
  return {
    oldestDay:
      state?.oldestDay && state.oldestDay < range.start
        ? state.oldestDay
        : range.start,
    newestDay:
      state?.newestDay && state.newestDay > range.end
        ? state.newestDay
        : range.end,
  };
}
