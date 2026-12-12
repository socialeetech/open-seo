import { isOwn } from "@/shared/local-seo-audit/analyze";
import { latestPerKeyword, scanMetrics, type ScanMetrics } from "./visibility";
import type {
  IntelBusiness,
  IntelData,
  IntelLatest,
  IntelTracker,
} from "./types";

// Why a business ranks where it does on the map. Google says local results
// come from three things: relevance (does the listing match the search),
// distance (how far it is from the searcher) and prominence (how well known
// and trusted it is). We can't read those directly, but a scan grid shows
// their fingerprints:
//
//   - Relevance fails when we're missing even next door to the business. At the
//     centre of the grid distance is as good as it gets, so a miss there is
//     about the listing, not the location.
//   - Distance shows as a fade: strong at the centre, then dropping ring by
//     ring. That's normal. What matters is how far out we hold the top 3.
//   - Prominence shows up against the rivals who do hold the top 3: far fewer
//     reviews, or a clearly lower rating.
//
// When more than one is off we name the first one in this order, because
// there's no point working on reviews for a search the listing isn't relevant to.

export type Verdict =
  | "relevance"
  | "prominence"
  | "distance"
  | "healthy"
  | "nodata";

export type Factor = {
  status: "good" | "weak" | "unknown";
  evidence: string;
};

export type RivalSnapshot = {
  key: string;
  title: string;
  top3: number;
  rating: number | null;
  reviews: number | null;
};

export type KeywordDiagnosis = {
  keyword: string;
  scanId: string;
  at: string;
  metrics: ScanMetrics;
  /** Score change since the scan before, in points, or null on a first scan. */
  change: number | null;
  verdict: Verdict;
  relevance: Factor;
  distance: Factor;
  prominence: Factor;
  /** The furthest ring where we still rank top 3 on most points, or null. */
  reach: number | null;
  rivals: RivalSnapshot[];
  own: { rating: number | null; reviews: number | null } | null;
};

const TOP3 = 3;
const MAX_RIVALS = 3;
/** Fewer reviews than this share of the rivals' middle is "far behind". */
const REVIEW_GAP = 0.6;
/** A rating this far under the rivals' middle is worth acting on. */
const RATING_GAP = 0.3;
/** Share of a ring that must be top 3 for us to say we "hold" it. */
const HOLD = 0.5;

function middle(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values];
  sorted.sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? (sorted[mid] ?? null)
    : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

function topRivals(
  tracker: IntelTracker,
  latest: IntelLatest,
  done: Set<string>,
): {
  rivals: RivalSnapshot[];
  own: IntelBusiness | null;
} {
  const counts = new Map<number, number>();
  let own: IntelBusiness | null = null;
  for (const [pointId, index, rank] of latest.cells) {
    const business = latest.businesses[index];
    if (!business) continue;
    if (isOwn(tracker, business)) {
      own = own ?? business;
      continue;
    }
    if (rank <= TOP3 && done.has(pointId))
      counts.set(index, (counts.get(index) ?? 0) + 1);
  }
  const ranked = [...counts]
    .map(([index, top3]) => ({ business: latest.businesses[index], top3 }))
    .flatMap((r) => (r.business ? [{ ...r, business: r.business }] : []));
  ranked.sort((a, b) => b.top3 - a.top3);
  const rivals = ranked.slice(0, MAX_RIVALS).map((r) => ({
    key: r.business.key,
    title: r.business.title,
    top3: r.top3,
    rating: r.business.rating,
    reviews: r.business.reviews,
  }));
  return { rivals, own };
}

function relevanceOf(m: ScanMetrics): Factor {
  if (m.centerRank === null) {
    return {
      status: "weak",
      evidence:
        m.found === 0
          ? "Not found anywhere on the map, not even at the centre."
          : "Not found at the centre of the map, where distance helps most. Elsewhere it shows up, so Google knows the business, but it doesn't treat it as a match for this search where it should be strongest.",
    };
  }
  if (m.centerRank > TOP3) {
    return {
      status: "weak",
      evidence: `Ranks ${m.centerRank} at the centre, where distance is no excuse. The listing isn't matching this search well enough.`,
    };
  }
  return {
    status: "good",
    evidence: `Ranks ${m.centerRank} at the centre, so the listing matches this search.`,
  };
}

/** How far out we still hold the top 3, in rings from the centre. */
function reachOf(m: ScanMetrics): number | null {
  let reach: number | null = null;
  for (const ring of m.rings) {
    const share = ring.done ? ring.top3 / ring.done : 0;
    if (share >= HOLD) reach = ring.ring;
    else break;
  }
  return reach;
}

function distanceOf(
  m: ScanMetrics,
  reach: number | null,
  ringCount: number,
): Factor {
  if (m.found === 0)
    return {
      status: "unknown",
      evidence: "Nothing to measure while the business isn't showing.",
    };
  if (reach === null) {
    return {
      status: "weak",
      evidence: "Doesn't hold the top 3 even right next to the business.",
    };
  }
  if (reach >= ringCount) {
    return {
      status: "good",
      evidence: "Holds the top 3 across the whole map.",
    };
  }
  return {
    status: reach <= 1 ? "weak" : "good",
    evidence: `Holds the top 3 out to ring ${reach} of ${ringCount}, then fades. That's how local search normally works: nearer wins.`,
  };
}

function prominenceOf(
  own: IntelBusiness | null,
  rivals: RivalSnapshot[],
): Factor {
  const reviews = rivals.flatMap((r) =>
    r.reviews === null ? [] : [r.reviews],
  );
  const ratings = rivals.flatMap((r) => (r.rating === null ? [] : [r.rating]));
  const midReviews = middle(reviews);
  const midRating = middle(ratings);
  if (!own || (own.reviews === null && own.rating === null)) {
    return {
      status: "unknown",
      evidence: "We don't have our own review numbers from this scan.",
    };
  }
  if (midReviews === null && midRating === null) {
    return {
      status: "unknown",
      evidence: "No rivals hold the top 3 here to compare against.",
    };
  }
  const notes: string[] = [];
  let weak = false;
  if (own.reviews !== null && midReviews !== null && midReviews > 0) {
    if (own.reviews < midReviews * REVIEW_GAP) {
      weak = true;
      notes.push(
        `${own.reviews} reviews against about ${Math.round(midReviews)} for the businesses holding the top 3`,
      );
    } else {
      notes.push(
        `${own.reviews} reviews, in line with the top 3 (about ${Math.round(midReviews)})`,
      );
    }
  }
  if (own.rating !== null && midRating !== null) {
    if (own.rating < midRating - RATING_GAP) {
      weak = true;
      notes.push(
        `rated ${own.rating.toFixed(1)} against ${midRating.toFixed(1)}`,
      );
    } else {
      notes.push(
        `rated ${own.rating.toFixed(1)} (they're at ${midRating.toFixed(1)})`,
      );
    }
  }
  const text = notes.join(", ");
  return {
    status: weak ? "weak" : "good",
    evidence: text.charAt(0).toUpperCase() + text.slice(1) + ".",
  };
}

function verdictOf(
  f: { relevance: Factor; distance: Factor; prominence: Factor },
  m: ScanMetrics,
): Verdict {
  if (f.relevance.status === "weak") return "relevance";
  if (f.prominence.status === "weak") return "prominence";
  if (f.distance.status === "weak" || m.coverage < 0.6) return "distance";
  return "healthy";
}

/** One diagnosis per tracked keyword, from its newest finished scan. */
export function diagnose(
  tracker: IntelTracker,
  data: IntelData,
): KeywordDiagnosis[] {
  const out: KeywordDiagnosis[] = [];
  for (const { keyword, latest, before } of latestPerKeyword(data.scans)) {
    const metrics = scanMetrics(latest.points, tracker.gridSize);
    if (!metrics) continue;
    const detail = data.latest.find((l) => l.scanId === latest.id);
    const done = new Set(
      latest.points.filter((p) => p.status === "completed").map((p) => p.id),
    );
    const { rivals, own } = detail
      ? topRivals(tracker, detail, done)
      : { rivals: [], own: null };
    const prev = before ? scanMetrics(before.points, tracker.gridSize) : null;
    const reach = reachOf(metrics);
    const ringCount = metrics.rings.at(-1)?.ring ?? 0;
    const relevance = relevanceOf(metrics);
    const distance = distanceOf(metrics, reach, ringCount);
    const prominence = prominenceOf(own, rivals);
    out.push({
      keyword,
      scanId: latest.id,
      at: latest.at,
      metrics,
      change: prev ? metrics.score - prev.score : null,
      verdict: verdictOf({ relevance, distance, prominence }, metrics),
      relevance,
      distance,
      prominence,
      reach,
      rivals,
      own: own ? { rating: own.rating, reviews: own.reviews } : null,
    });
  }
  out.sort((a, b) => a.metrics.score - b.metrics.score);
  return out;
}
