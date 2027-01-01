import { sort } from "remeda";
import { SIGNALS, type PageRead, type Signal } from "./types";

// Your page next to the pages people compare it with.

export type OfferComparison = {
  rivals: number;
  /** The middle rival price in the same currency, or null without one. */
  rivalPrice: number | null;
  /** 0.2 means 20% dearer than that. */
  dearerBy: number | null;
  /** What at least half the rivals show and this page doesn't. */
  missing: Signal[];
  /** What this page shows and fewer than half the rivals do. */
  ahead: Signal[];
  rivalReviews: number | null;
};

function middle(values: number[]): number | null {
  const sorted = sort(values, (a, b) => a - b);
  const at = Math.floor(sorted.length / 2);
  const high = sorted[at];
  if (high === undefined) return null;
  return sorted.length % 2 === 1 ? high : ((sorted[at - 1] ?? high) + high) / 2;
}

export function compareOffers(
  own: PageRead,
  rivals: PageRead[],
): OfferComparison {
  const rivalPrice = middle(
    rivals.flatMap((r) =>
      r.price !== null && r.currency === own.currency ? [r.price] : [],
    ),
  );
  const common = (signal: Signal) =>
    rivals.length > 0 &&
    rivals.filter((r) => r.signals.includes(signal)).length * 2 >=
      rivals.length;
  return {
    rivals: rivals.length,
    rivalPrice,
    dearerBy:
      own.price !== null && rivalPrice !== null && rivalPrice > 0
        ? own.price / rivalPrice - 1
        : null,
    missing: SIGNALS.filter((s) => common(s) && !own.signals.includes(s)),
    ahead: SIGNALS.filter(
      (s) => rivals.length > 0 && !common(s) && own.signals.includes(s),
    ),
    rivalReviews: middle(
      rivals.flatMap((r) => (r.reviews === null ? [] : [r.reviews])),
    ),
  };
}
