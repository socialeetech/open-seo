import { describe, expect, it } from "vitest";
import { buildLeague, sectorLeaders } from "./competitors";
import { dataFrom, scanWith, tracker } from "./fixtures";

// Own wins the middle row; rival takes the whole north and south edge.
const built = scanWith({
  ranks: {
    own: [null, null, null, 2, 1, 3, null, null, null],
    rival: [1, 1, 1, 5, 2, 4, 1, 1, 1],
    third: [2, 3, 2, null, null, null, 2, 3, 2],
  },
  businesses: {
    own: { reviews: 40, rating: 4.1 },
    rival: { reviews: 400, rating: 4.8 },
  },
});

describe("buildLeague", () => {
  const league = buildLeague(tracker, dataFrom(built));

  it("scores everyone over the same cells", () => {
    expect(league.cells).toBe(9);
    expect(league.own.found).toBe(3);
    expect(league.own.top3).toBe(3);
    expect(league.own.coverage).toBeCloseTo(3 / 9);
    const rival = league.rivals.find((r) => r.key === "rival");
    expect(rival?.found).toBe(9);
    expect(rival?.top3).toBe(7);
    expect(rival?.reviews).toBe(400);
  });

  it("counts a miss as 21 in the average", () => {
    expect(league.own.avgRankAll).toBeCloseTo((2 + 1 + 3 + 6 * 21) / 9);
  });

  it("compares each rival with us cell by cell", () => {
    const rival = league.rivals.find((r) => r.key === "rival");
    // We win p3? we 2 vs 5 yes. p4: 1 vs 2 yes. p5: 3 vs 4 yes. The other 6 are theirs.
    expect(rival?.versus).toEqual({
      wins: 3,
      losses: 6,
      ties: 0,
      takeovers: 6,
    });
  });

  it("puts the rival that hurts most first", () => {
    expect(league.rivals[0]?.key).toBe("rival");
  });

  it("still returns a row for us when we never appear", () => {
    const none = scanWith({ ranks: { rival: [1, 1, 1, 1, 1, 1, 1, 1, 1] } });
    const out = buildLeague(tracker, dataFrom(none));
    expect(out.own).toMatchObject({
      found: 0,
      top3: 0,
      title: "Rangoli Clinic",
    });
    expect(out.rivals[0]?.versus?.losses).toBe(9);
  });
});

describe("review pace", () => {
  it("uses the oldest saved check to see how fast reviews are arriving", () => {
    const data = dataFrom(
      scanWith({
        at: "2026-12-01T00:00:00Z",
        ranks: {
          own: [1, 1, 1, 1, 1, 1, 1, 1, 1],
          rival: [2, 2, 2, 2, 2, 2, 2, 2, 2],
        },
        businesses: { own: { reviews: 50 }, rival: { reviews: 130 } },
      }),
    );
    data.earlier = [
      {
        scanId: "old",
        keyword: "ivf",
        at: "2026-11-01T00:00:00Z",
        businesses: [
          {
            key: "own",
            title: "own",
            cid: "own-cid",
            placeId: null,
            address: null,
            rating: 4,
            reviews: 44,
          },
          {
            key: "rival",
            title: "rival",
            cid: null,
            placeId: null,
            address: null,
            rating: 4,
            reviews: 100,
          },
        ],
      },
    ];
    const league = buildLeague(tracker, data);
    // 30 days apart, so the gain is the monthly pace.
    expect(league.own.reviewPace).toBeCloseTo(6, 0);
    expect(league.rivals[0]?.reviewPace).toBeCloseTo(30, 0);
  });

  it("says nothing when the checks are only days apart", () => {
    const data = dataFrom(
      scanWith({
        at: "2026-12-01T00:00:00Z",
        ranks: { own: [1, 1, 1, 1, 1, 1, 1, 1, 1] },
      }),
    );
    data.earlier = [
      {
        scanId: "old",
        keyword: "ivf",
        at: "2026-11-30T00:00:00Z",
        businesses: [
          {
            key: "own",
            title: "own",
            cid: "own-cid",
            placeId: null,
            address: null,
            rating: 4,
            reviews: 1,
          },
        ],
      },
    ];
    expect(buildLeague(tracker, data).own.reviewPace).toBeNull();
  });
});

describe("sectorLeaders", () => {
  it("names who holds each direction", () => {
    const leaders = sectorLeaders(tracker, dataFrom(built));
    const north = leaders.find((l) => l.sector === "N");
    expect(north?.ownTop3).toBe(0);
    expect(north?.leader?.title).toBe("rival");
    const east = leaders.find((l) => l.sector === "E");
    expect(east?.ownTop3).toBe(1);
  });
});
