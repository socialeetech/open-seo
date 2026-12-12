import { totalsByPage } from "./aggregate";
import { logScale } from "./ctr";
import { clamp } from "./ctr";
import type { Decay, DecayCause, Row } from "./types";

// Pages whose search traffic fell between the last 28 days and the 28 before.
// Two short windows are noisy and seasonal, so only clear drops on pages with
// real traffic are listed.
const MIN_CLICKS_BEFORE = 15;
const MIN_IMPRESSIONS_BEFORE = 200;
const CLICK_DROP = 0.3;
const IMPRESSION_DROP = 0.35;
const POSITION_DROP = 3;
const MAX_ROWS = 40;

function lostQueries(current: Row[], previous: Row[], page: string) {
  const now = new Map<string, number>();
  for (const r of current)
    if (r.page === page) now.set(r.query, (now.get(r.query) ?? 0) + r.clicks);
  const lost = new Map<string, number>();
  for (const r of previous) {
    if (r.page !== page) continue;
    lost.set(r.query, (lost.get(r.query) ?? 0) + r.clicks);
  }
  const out: Array<{ query: string; lost: number }> = [];
  for (const [query, before] of lost) {
    const drop = before - (now.get(query) ?? 0);
    if (drop >= 1) out.push({ query, lost: drop });
  }
  out.sort((a, b) => b.lost - a.lost);
  return out.slice(0, 5);
}

function causeOf(input: {
  positionDelta: number;
  impressionChange: number;
  ctrChange: number;
}): DecayCause {
  if (input.positionDelta >= 2) return "rank";
  if (input.impressionChange <= -0.25 && input.ctrChange > -0.25)
    return "demand";
  if (input.ctrChange <= -0.25 && input.impressionChange > -0.25) return "ctr";
  return "mixed";
}

const ADVICE: Record<DecayCause, string> = {
  rank: "The page slipped down the results. Check what now ranks above it, then refresh the page: update facts and dates, add the sections the newer pages have, and point fresh internal links at it.",
  demand:
    "It holds its spot but fewer people are searching or seeing it. This is often seasonal. Compare with the same weeks last year before spending time here.",
  ctr: "It still shows as often but fewer click. Look at the live results for this search: a rival title, an answer box or an AI answer may be taking the click. Rewrite the title and description.",
  mixed:
    "Both views and clicks fell. Open the page, check it's still accurate and complete, and compare it with the pages above it.",
};

export function findDecay(input: { current: Row[]; previous: Row[] }): Decay[] {
  const now = totalsByPage(input.current);
  const before = totalsByPage(input.previous);
  const out: Decay[] = [];
  let worst = 1;
  for (const old of before.values()) {
    if (
      old.clicks < MIN_CLICKS_BEFORE &&
      old.impressions < MIN_IMPRESSIONS_BEFORE
    )
      continue;
    const cur = now.get(old.page) ?? {
      page: old.page,
      clicks: 0,
      impressions: 0,
      position: 0,
    };
    const clickChange =
      old.clicks > 0 ? (cur.clicks - old.clicks) / old.clicks : 0;
    const impressionChange =
      old.impressions > 0
        ? (cur.impressions - old.impressions) / old.impressions
        : 0;
    const positionDelta = cur.impressions > 0 ? cur.position - old.position : 0;
    const clicksDropped =
      old.clicks >= MIN_CLICKS_BEFORE && clickChange <= -CLICK_DROP;
    const viewsDropped =
      old.impressions >= MIN_IMPRESSIONS_BEFORE &&
      impressionChange <= -IMPRESSION_DROP;
    const slipped = old.impressions >= 100 && positionDelta >= POSITION_DROP;
    if (!clicksDropped && !viewsDropped && !slipped) continue;
    const ctrBefore = old.impressions > 0 ? old.clicks / old.impressions : 0;
    const ctrNow = cur.impressions > 0 ? cur.clicks / cur.impressions : 0;
    const ctrChange = ctrBefore > 0 ? (ctrNow - ctrBefore) / ctrBefore : 0;
    const cause = causeOf({ positionDelta, impressionChange, ctrChange });
    const lostClicks = Math.max(0, old.clicks - cur.clicks);
    worst = Math.max(worst, lostClicks);
    out.push({
      page: old.page,
      clicksNow: cur.clicks,
      clicksBefore: old.clicks,
      impressionsNow: cur.impressions,
      impressionsBefore: old.impressions,
      positionNow: cur.position,
      positionBefore: old.position,
      changePct: Math.round(clickChange * 100),
      cause,
      lostQueries: lostQueries(input.current, input.previous, old.page),
      priority: lostClicks,
      advice: ADVICE[cause],
    });
  }
  for (const d of out)
    d.priority = Math.round(
      clamp(20 + 0.8 * logScale(d.priority, worst), 0, 100),
    );
  out.sort((a, b) => b.priority - a.priority);
  return out.slice(0, MAX_ROWS);
}
