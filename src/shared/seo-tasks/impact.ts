import { pageKey } from "@/shared/page-key";
import type { Row } from "@/shared/seo-plan/types";
import type { TaskBaseline } from "./types";

// A full 28 days after the change to hold against the 28 before it. Search
// Console runs about three days behind, so any sooner mixes the two.
const IMPACT_WAIT_DAYS = 31;

type Window = { start: string; end: string };

/** One page's search numbers, optionally for a single query. */
export function measure(
  rows: Row[],
  url: string,
  query: string | null,
  window: Window,
): TaskBaseline {
  const key = pageKey(url);
  let clicks = 0;
  let impressions = 0;
  let weighted = 0;
  for (const row of rows) {
    if (pageKey(row.page) !== key) continue;
    if (query && row.query.toLowerCase() !== query.toLowerCase()) continue;
    clicks += row.clicks;
    impressions += row.impressions;
    weighted += row.position * row.impressions;
  }
  return {
    clicks,
    impressions,
    position: impressions > 0 ? weighted / impressions : 0,
    start: window.start,
    end: window.end,
  };
}

export type Impact =
  | { ready: false; daysLeft: number }
  | {
      ready: true;
      clicks: number;
      impressions: number;
      /** Negative is better: the page moved up. */
      position: number | null;
      verdict: "up" | "down" | "flat";
      note: string;
    };

const DAY = 86_400_000;

function verdictOf(clicks: number, base: number, position: number | null) {
  const floor = Math.max(3, base * 0.15);
  if (clicks >= floor) return "up" as const;
  if (clicks <= -floor) return "down" as const;
  if (position !== null && position <= -1.5 && clicks >= 0)
    return "up" as const;
  if (position !== null && position >= 1.5 && clicks <= 0)
    return "down" as const;
  return "flat" as const;
}

const NOTE = {
  up: "Better than the 28 days before the change. Seasonality and other edits also move this, so treat it as a sign, not proof.",
  down: "Lower than before. Check the date against any Google update or a seasonal dip before undoing the change.",
  flat: "No clear movement yet. Small pages need a few more weeks to show a real change.",
} as const;

/** What changed on a page since its task was marked done. */
export function impactOf(
  baseline: TaskBaseline | null,
  now: TaskBaseline | null,
  doneAt: string | null,
  today: Date,
): Impact | null {
  if (!baseline || !doneAt) return null;
  const age = Math.floor((today.getTime() - new Date(doneAt).getTime()) / DAY);
  if (age < IMPACT_WAIT_DAYS) {
    return { ready: false, daysLeft: IMPACT_WAIT_DAYS - age };
  }
  if (!now) return null;
  const clicks = now.clicks - baseline.clicks;
  const impressions = now.impressions - baseline.impressions;
  const bothRanked = baseline.position > 0 && now.position > 0;
  const position = bothRanked
    ? Math.round((now.position - baseline.position) * 10) / 10
    : null;
  const verdict = verdictOf(clicks, baseline.clicks, position);
  return {
    ready: true,
    clicks,
    impressions,
    position,
    verdict,
    note: NOTE[verdict],
  };
}
