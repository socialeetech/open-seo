import { sort } from "remeda";
import { BASELINE_DAYS, DROP_DAYS } from "./detect";

// Which pages and searches lost the most, from range totals. Quick and rough:
// the winners here get their days compared properly.

type Totals = {
  name: string;
  clicks: number;
  impressions: number;
  positionWeight: number;
};

const SCALE = DROP_DAYS / BASELINE_DAYS;
/** How many of the biggest losers get their days compared. */
const CANDIDATES = 15;
const PAGES_NAMED = 3;

/** The biggest losers by total, worst first. */
export function losers(recent: Totals[], usual: Totals[]): string[] {
  const now = new Map(recent.map((r) => [r.name, r]));
  const scored = usual.map((u) => {
    const r = now.get(u.name);
    const lostClicks = Number(u.clicks) * SCALE - Number(r?.clicks ?? 0);
    const fell =
      r && Number(r.impressions) > 0 && Number(u.impressions) > 0
        ? Number(r.positionWeight) / Number(r.impressions) -
          Number(u.positionWeight) / Number(u.impressions)
        : 0;
    const views = Number(u.impressions) * SCALE;
    // A fall in position is worth roughly what those views could have clicked.
    return {
      name: u.name,
      loss: Math.max(lostClicks, fell >= 3 ? views * 0.02 : 0),
    };
  });
  return sort(
    scored.filter((s) => s.loss > 0),
    (a, b) => b.loss - a.loss,
  )
    .slice(0, CANDIDATES)
    .map((s) => s.name);
}

export type LostPage = { page: string; clicks: number; expected: number };

/** The pages behind a fall of the whole site, by clicks lost. */
export function lostPages(recent: Totals[], usual: Totals[]): LostPage[] {
  const now = new Map(recent.map((r) => [r.name, Number(r.clicks)]));
  return sort(
    usual
      .map((u) => ({
        page: u.name,
        clicks: now.get(u.name) ?? 0,
        expected: Number(u.clicks) * SCALE,
      }))
      .filter((p) => p.expected - p.clicks >= 1),
    (a, b) => b.expected - b.clicks - (a.expected - a.clicks),
  ).slice(0, PAGES_NAMED);
}
