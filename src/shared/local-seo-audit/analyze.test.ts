import { describe, expect, it } from "vitest";
import {
  analyzeLocal,
  auditKeyword,
  type AuditPoint,
  type AuditResult,
  type AuditScan,
  type AuditTracker,
} from "./analyze";

const NOT_FOUND: Array<number | null> = Array.from({ length: 9 }, () => null);

const tracker: AuditTracker = {
  title: "Socialee",
  cid: "111",
  placeId: null,
  gridSize: 3,
};

// A 3x3 grid, row-major. rank by point index, null = not found.
function grid(ranks: Array<number | null>, listings = 20): AuditPoint[] {
  return ranks.map((rank, i) => ({
    id: `p${i}`,
    row: Math.floor(i / 3),
    col: i % 3,
    status: "completed",
    rank,
    resultsCount: listings,
  }));
}

type Listing = {
  id: string;
  title: string;
  rank: number;
  rating: number | null;
  reviews: number | null;
  cid?: string;
};

function result(pointId: string, listing: Listing): AuditResult {
  return {
    pointId,
    id: listing.id,
    title: listing.title,
    cid: listing.cid ?? null,
    placeId: null,
    address: null,
    rating: listing.rating,
    reviews: listing.reviews,
    rank: listing.rank,
  };
}

// Rival A is top 3 everywhere with many reviews. We have 25 reviews.
function scanWith(ranks: Array<number | null>): AuditScan {
  const points = grid(ranks);
  const results = points.flatMap((p) => [
    result(p.id, {
      id: "a",
      title: "Rival A",
      rank: 1,
      rating: 4.9,
      reviews: 200,
    }),
    ...(p.rank
      ? [
          result(p.id, {
            id: "me",
            title: "Socialee",
            rank: p.rank,
            rating: 5,
            reviews: 25,
            cid: "111",
          }),
        ]
      : []),
  ]);
  return { keyword: "digital marketing agency", points, results };
}

describe("auditKeyword", () => {
  it("counts coverage, finds our own listing and ranks the rivals", () => {
    const audit = auditKeyword(
      tracker,
      scanWith([2, 2, null, 3, 1, null, null, null, null]),
    );
    expect(audit.done).toBe(9);
    expect(audit.found).toBe(4);
    expect(audit.top3).toBe(4);
    expect(audit.centerRank).toBe(1);
    expect(audit.own).toEqual({ rating: 5, reviews: 25 });
    expect(audit.rivals[0].title).toBe("Rival A");
    expect(audit.rivals[0].top3Points).toBe(9);
    expect(audit.rings).toEqual([
      { ring: 0, found: 1, total: 1 },
      { ring: 1, found: 3, total: 8 },
    ]);
  });
});

describe("analyzeLocal", () => {
  it("flags a review gap with how many reviews would close it", () => {
    const { findings } = analyzeLocal({
      tracker,
      scans: [scanWith([2, 2, 2, 3, 1, 3, 2, 2, 2])],
      previous: [],
    });
    const gap = findings.find((f) => f.id.startsWith("reviews:"));
    expect(gap?.severity).toBe("high");
    expect(gap?.evidence).toContain("25 reviews");
    expect(gap?.evidence).toContain("175 more");
    expect(gap?.basis).toBe("google");
  });

  it("says so when the listing isn't found anywhere", () => {
    const { findings } = analyzeLocal({
      tracker,
      scans: [scanWith(NOT_FOUND)],
      previous: [],
    });
    expect(findings.map((f) => f.id)).toContain(
      "not_found:digital marketing agency",
    );
    expect(findings[0].severity).toBe("high");
  });

  it("notices a listing that only ranks at the center", () => {
    const { findings } = analyzeLocal({
      tracker,
      scans: [scanWith([null, null, null, null, 1, null, null, null, null])],
      previous: [],
    });
    expect(findings.some((f) => f.id.startsWith("fade:"))).toBe(true);
  });

  it("flags a drop against the check before", () => {
    const good = scanWith([1, 1, 1, 1, 1, 1, 1, 1, 1]);
    const bad = scanWith([null, null, 2, null, 1, null, null, null, null]);
    const { findings } = analyzeLocal({
      tracker,
      scans: [bad],
      previous: [good],
    });
    expect(findings.some((f) => f.id.startsWith("drop:"))).toBe(true);
  });

  it("flags a keyword that returns very few listings", () => {
    const points = grid(NOT_FOUND, 2);
    const { findings } = analyzeLocal({
      tracker,
      scans: [{ keyword: "d2c agency in ahmedabad", points, results: [] }],
      previous: [],
    });
    expect(findings.some((f) => f.id.startsWith("thin:"))).toBe(true);
  });
});
