import { addDays } from "@/shared/experiments/windows";

// Three bad days in a row, against what the same weekdays normally bring. One
// bad day is noise, and comparing weekdays keeps a quiet Sunday from counting.

export type SearchDay = {
  day: string;
  clicks: number;
  impressions: number;
  position: number;
};

export const DROP_DAYS = 3;
export const BASELINE_DAYS = 28;
const MIN_EXPECTED_CLICKS = 10;
const MAX_CLICK_SHARE = 0.7;
const MIN_POSITION_FALL = 3;
const MIN_DAILY_IMPRESSIONS = 10;
/** Falls beyond the second page change nothing a searcher sees. */
const WORST_WATCHED_POSITION = 20;
const RECOVERED_SHARE = 0.85;
const RECOVERED_POSITIONS = 1.5;

export type Drop = {
  kind: "clicks" | "rank";
  firstDay: string;
  lastDay: string;
  /** Clicks over the bad days, and what those weekdays normally bring. */
  clicks: number;
  expectedClicks: number;
  impressions: number;
  expectedImpressions: number;
  /** null when the page didn't show at all. */
  position: number | null;
  usualPosition: number | null;
};

const daysFrom = (first: string, count: number) =>
  Array.from({ length: count }, (_, i) => addDays(first, i));
const weekdayOf = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();

function averagePosition(days: SearchDay[]): number | null {
  const shown = days.reduce((sum, d) => sum + d.impressions, 0);
  if (shown === 0) return null;
  return days.reduce((sum, d) => sum + d.position * d.impressions, 0) / shown;
}

/** Reads the days from `firstDay` against the four weeks before `usualUntil`. */
function compare(rows: SearchDay[], firstDay: string, usualUntil = firstDay) {
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const read = (day: string): SearchDay =>
    byDay.get(day) ?? { day, clicks: 0, impressions: 0, position: 0 };
  const usual = daysFrom(
    addDays(usualUntil, -BASELINE_DAYS),
    BASELINE_DAYS,
  ).map(read);
  const recent = daysFrom(firstDay, DROP_DAYS).map(read);
  const weeks = BASELINE_DAYS / 7;
  const expected = recent.map((r) => {
    const same = usual.filter((u) => weekdayOf(u.day) === weekdayOf(r.day));
    return {
      clicks: same.reduce((sum, d) => sum + d.clicks, 0) / weeks,
      impressions: same.reduce((sum, d) => sum + d.impressions, 0) / weeks,
    };
  });
  return { usual, recent, expected };
}

/** The drop that began on `firstDay`, or null when the days look normal. */
export function detectDrop(rows: SearchDay[], firstDay: string): Drop | null {
  const { usual, recent, expected } = compare(rows, firstDay);
  const clicks = recent.reduce((sum, d) => sum + d.clicks, 0);
  const expectedClicks = expected.reduce((sum, d) => sum + d.clicks, 0);
  const usualPosition = averagePosition(usual);
  const lost = expectedClicks - clicks;
  const clicksFell =
    expectedClicks >= MIN_EXPECTED_CLICKS &&
    clicks <= expectedClicks * MAX_CLICK_SHARE &&
    // Small counts bounce around: ask for more than chance would give.
    lost >= 2 * Math.sqrt(expectedClicks) &&
    recent.every((d, i) => d.clicks < (expected[i]?.clicks ?? 0));
  const rankFell =
    usualPosition !== null &&
    usualPosition <= WORST_WATCHED_POSITION &&
    usual.reduce((sum, d) => sum + d.impressions, 0) / BASELINE_DAYS >=
      MIN_DAILY_IMPRESSIONS &&
    recent.every(
      (d) =>
        d.impressions >= MIN_DAILY_IMPRESSIONS / 2 &&
        d.position - usualPosition >= MIN_POSITION_FALL,
    );
  if (!clicksFell && !rankFell) return null;
  return {
    kind: clicksFell ? "clicks" : "rank",
    firstDay,
    lastDay: addDays(firstDay, DROP_DAYS - 1),
    clicks,
    expectedClicks,
    impressions: recent.reduce((sum, d) => sum + d.impressions, 0),
    expectedImpressions: expected.reduce((sum, d) => sum + d.impressions, 0),
    position: averagePosition(recent),
    usualPosition,
  };
}

/** Whether the latest days are back to how things were before `droppedOn`. */
export function hasRecovered(
  rows: SearchDay[],
  droppedOn: string,
  lastDay: string,
): boolean {
  const { usual, recent, expected } = compare(
    rows,
    addDays(lastDay, 1 - DROP_DAYS),
    droppedOn,
  );
  const position = averagePosition(recent);
  const usualPosition = averagePosition(usual);
  if (position === null || usualPosition === null) return false;
  const clicks = recent.reduce((sum, d) => sum + d.clicks, 0);
  const expectedClicks = expected.reduce((sum, d) => sum + d.clicks, 0);
  return (
    clicks >= expectedClicks * RECOVERED_SHARE &&
    position <= usualPosition + RECOVERED_POSITIONS
  );
}
