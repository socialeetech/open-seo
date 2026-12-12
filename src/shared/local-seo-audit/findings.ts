// Turns a keyword's grid coverage and rivals into prioritised things to change.
// Thresholds are rules of thumb and each finding says what it rests on.

import type { AuditScan, AuditTracker, Finding, KeywordAudit } from "./types";

const TOP3 = 3;
const REVIEW_GAP_RATIO = 1.5;
const REVIEW_GAP_MIN = 10;
const RATING_GAP = 0.3;
const FADE_OUTER_SHARE = 0.4;
const DOMINANCE_SHARE = 0.6;
const OWN_WEAK_SHARE = 0.3;
const DROP_POINTS = 15;
const THIN_RESULTS = 5;
const DIRECTION_GAP = 0.4;
const MIN_DIRECTION_POINTS = 3;

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values];
  sorted.sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function pct(part: number, whole: number): number {
  return whole === 0 ? 0 : Math.round((part / whole) * 100);
}

function directionShares(tracker: AuditTracker, scan: AuditScan) {
  const middle = (tracker.gridSize - 1) / 2;
  const sides = {
    north: { found: 0, total: 0 },
    south: { found: 0, total: 0 },
    west: { found: 0, total: 0 },
    east: { found: 0, total: 0 },
  };
  for (const p of scan.points) {
    if (p.status !== "completed") continue;
    const dRow = p.row - middle;
    const dCol = p.col - middle;
    if (dRow === 0 && dCol === 0) continue;
    // Each point counts toward the side it leans furthest to.
    const side =
      Math.abs(dRow) >= Math.abs(dCol)
        ? dRow < 0
          ? "north"
          : "south"
        : dCol < 0
          ? "west"
          : "east";
    sides[side].total += 1;
    if (p.rank !== null) sides[side].found += 1;
  }
  return sides;
}

export function keywordFindings(
  tracker: AuditTracker,
  audit: KeywordAudit,
  scan: AuditScan,
  previous: KeywordAudit | null,
): Finding[] {
  const out: Finding[] = [];
  const k = audit.keyword;
  if (audit.done === 0) return out;

  if (audit.found === 0) {
    out.push({
      id: `not_found:${k}`,
      severity: "high",
      basis: "google",
      keyword: k,
      title: `Not in the top 20 anywhere for "${k}"`,
      evidence: `0 of ${audit.done} grid points returned your listing.`,
      steps: [
        "Check that your primary category describes what this keyword is looking for. Google matches searches to profiles on relevance first.",
        "Make sure the profile is verified and complete: services, description and attributes filled in with plain words customers use.",
        "Have a page on your website that is clearly about this service, and link to it from the profile.",
        "If the keyword names a place, check that your listing's address is actually in or near it.",
      ],
    });
  }

  if (
    audit.centerListings !== null &&
    audit.centerListings <= THIN_RESULTS &&
    audit.done > 0
  ) {
    out.push({
      id: `thin:${k}`,
      severity: "low",
      basis: "data",
      keyword: k,
      title: `"${k}" returns only ${audit.centerListings} listings`,
      evidence:
        "Google showed this few businesses at the center of the grid. A keyword that already names a city is searched as a city, so the map above barely changes from point to point.",
      steps: [
        "Track the broader version without the place name (for example the service alone) to see how you rank street by street.",
        "Keep this keyword for a city-level view.",
      ],
    });
  }

  const maxRing = Math.max(0, ...audit.rings.map((r) => r.ring));
  // The outer half of the grid, so a 3x3 grid still has an outer ring.
  const outer = audit.rings.filter((r) => r.ring > maxRing / 2);
  const outerTotal = outer.reduce((sum, r) => sum + r.total, 0);
  const outerFound = outer.reduce((sum, r) => sum + r.found, 0);
  const centerRanks = audit.centerRank !== null && audit.centerRank <= TOP3;
  if (
    centerRanks &&
    outerTotal >= MIN_DIRECTION_POINTS &&
    outerFound / outerTotal < FADE_OUTER_SHARE
  ) {
    out.push({
      id: `fade:${k}`,
      severity: "medium",
      basis: "google",
      keyword: k,
      title: `Strong at the center, fades further out for "${k}"`,
      evidence: `You hold the top 3 at the center but appear at only ${outerFound} of ${outerTotal} points in the outer part of the grid (${pct(outerFound, outerTotal)}%).`,
      steps: [
        "Distance is one of Google's three local factors, so farther away you need more prominence to win: more recent reviews, links and mentions from local sites.",
        "Add pages for the areas you serve, each with real local detail, and link them from the profile and the site.",
        "If you serve customers at their address, set the service areas on the profile.",
      ],
    });
  }

  const sides = directionShares(tracker, scan);
  const measured = Object.entries(sides).filter(
    ([, v]) => v.total >= MIN_DIRECTION_POINTS,
  );
  if (measured.length >= 2) {
    const shares = measured.map(([name, v]) => ({
      name,
      share: v.found / v.total,
      found: v.found,
      total: v.total,
    }));
    shares.sort((a, b) => a.share - b.share);
    const weakest = shares[0];
    const strongest = shares[shares.length - 1];
    if (strongest.share - weakest.share >= DIRECTION_GAP) {
      out.push({
        id: `side:${k}`,
        severity: "low",
        basis: "data",
        keyword: k,
        title: `Weak to the ${weakest.name} for "${k}"`,
        evidence: `You appear at ${weakest.found} of ${weakest.total} points to the ${weakest.name}, against ${strongest.found} of ${strongest.total} to the ${strongest.name}.`,
        steps: [
          `Open the map and look at who ranks to the ${weakest.name}. A competitor based there beats you on distance, so you need to beat them on reviews and relevance.`,
        ],
      });
    }
  }

  const rivalReviews = audit.rivals
    .slice(0, TOP3)
    .map((r) => r.reviews)
    .filter((n): n is number => n !== null);
  const rivalRatings = audit.rivals
    .slice(0, TOP3)
    .map((r) => r.rating)
    .filter((n): n is number => n !== null);
  const rivalMedian = median(rivalReviews);
  if (
    audit.own?.reviews != null &&
    rivalMedian !== null &&
    rivalMedian >= audit.own.reviews * REVIEW_GAP_RATIO &&
    rivalMedian - audit.own.reviews >= REVIEW_GAP_MIN
  ) {
    const gap = Math.ceil(rivalMedian - audit.own.reviews);
    out.push({
      id: `reviews:${k}`,
      severity: "high",
      basis: "google",
      keyword: k,
      title: `Fewer reviews than the businesses beating you for "${k}"`,
      evidence: `You have ${audit.own.reviews} reviews. The leading rivals have a median of ${Math.round(rivalMedian)}, so about ${gap} more would close the gap.`,
      steps: [
        "Google says review count and score count toward local ranking. Ask recent customers for a review soon after the job, with a direct link to your review form.",
        "Reply to every review, new and old.",
        "Don't buy or trade reviews. That breaks Google's rules.",
      ],
    });
  }
  const rivalRating = median(rivalRatings);
  if (
    audit.own?.rating != null &&
    rivalRating !== null &&
    rivalRating - audit.own.rating >= RATING_GAP
  ) {
    out.push({
      id: `rating:${k}`,
      severity: "medium",
      basis: "google",
      keyword: k,
      title: `Lower rating than the leaders for "${k}"`,
      evidence: `You are at ${audit.own.rating.toFixed(1)}. The leading rivals sit around ${rivalRating.toFixed(1)}.`,
      steps: [
        "Read your lowest reviews for a repeated complaint and fix that first.",
        "Reply to negative reviews politely and say what you changed.",
      ],
    });
  }

  const lead = audit.rivals[0];
  if (
    lead &&
    audit.done > 0 &&
    lead.top3Points / audit.done >= DOMINANCE_SHARE &&
    audit.top3 / audit.done < OWN_WEAK_SHARE
  ) {
    out.push({
      id: `rival:${k}`,
      severity: "medium",
      basis: "practice",
      keyword: k,
      title: `${lead.title} holds the top 3 across the area for "${k}"`,
      evidence: `It is in the top 3 at ${lead.top3Points} of ${audit.done} points. You are at ${audit.top3}.`,
      steps: [
        "Open its profile and compare categories, services, photos, posts and description with yours.",
        "Look at its website for the page that targets this keyword and what it covers that yours doesn't.",
      ],
    });
  }

  if (previous && previous.done > 0) {
    const was = pct(previous.top3, previous.done);
    const now = pct(audit.top3, audit.done);
    if (was - now >= DROP_POINTS) {
      out.push({
        id: `drop:${k}`,
        severity: "medium",
        basis: "data",
        keyword: k,
        title: `Top 3 coverage fell for "${k}"`,
        evidence: `You were in the top 3 at ${was}% of points last check and ${now}% now.`,
        steps: [
          "Check the profile for edits, a suspension, a changed category or hours, or a new competitor nearby.",
          "Look at the history view to see which part of the area you lost.",
        ],
      });
    }
  }
  return out;
}
