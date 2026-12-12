import { describe, expect, it } from "vitest";
import { diagnose } from "./diagnose";
import { dataFrom, scanWith, tracker } from "./fixtures";

const ALL1 = [1, 1, 1, 1, 1, 1, 1, 1, 1];
const RIVAL = [2, 2, 2, 2, 2, 2, 2, 2, 2];

function first(input: Parameters<typeof scanWith>[0]) {
  const [d] = diagnose(tracker, dataFrom(scanWith(input)));
  if (!d) throw new Error("no diagnosis");
  return d;
}

describe("diagnose", () => {
  it("blames relevance when we're missing at the centre", () => {
    const d = first({
      ranks: { own: [4, 5, 6, 7, null, 8, 9, 10, 11], rival: ALL1 },
    });
    expect(d.verdict).toBe("relevance");
    expect(d.relevance.status).toBe("weak");
    expect(d.relevance.evidence).toMatch(/centre/);
  });

  it("blames relevance first even when reviews are also low", () => {
    const d = first({
      ranks: {
        own: [null, null, null, null, 9, null, null, null, null],
        rival: ALL1,
      },
      businesses: { own: { reviews: 5 }, rival: { reviews: 500 } },
    });
    expect(d.verdict).toBe("relevance");
    expect(d.prominence.status).toBe("weak");
  });

  it("blames prominence when we rank at the centre but trail on reviews", () => {
    const d = first({
      ranks: { own: [1, 1, 1, 1, 1, 1, 1, 1, 1], rival: RIVAL, other: RIVAL },
      businesses: {
        own: { reviews: 20, rating: 4.0 },
        rival: { reviews: 300, rating: 4.7 },
        other: { reviews: 250, rating: 4.6 },
      },
    });
    // We hold the top 3 everywhere, so prominence isn't what's costing us on
    // this scan - but it should still be flagged as weak for the next push.
    expect(d.prominence.status).toBe("weak");
    expect(d.prominence.evidence).toMatch(/20 reviews/);
    expect(d.verdict).toBe("prominence");
  });

  it("calls a fade distance when the centre is fine and reviews match", () => {
    const d = first({
      ranks: {
        own: [null, null, null, null, 1, null, null, null, null],
        rival: [1, 1, 1, 2, 2, 2, 1, 1, 1],
      },
      businesses: {
        own: { reviews: 200, rating: 4.6 },
        rival: { reviews: 220, rating: 4.6 },
      },
    });
    expect(d.relevance.status).toBe("good");
    expect(d.reach).toBe(0);
    expect(d.verdict).toBe("distance");
  });

  it("says healthy when we hold the top 3 everywhere with solid reviews", () => {
    const d = first({
      ranks: { own: ALL1, rival: RIVAL },
      businesses: {
        own: { reviews: 300, rating: 4.8 },
        rival: { reviews: 250, rating: 4.5 },
      },
    });
    expect(d.verdict).toBe("healthy");
    expect(d.reach).toBe(1);
    expect(d.distance.evidence).toMatch(/whole map/);
  });

  it("lists the rivals holding the most top-3 spots", () => {
    const d = first({
      ranks: {
        own: [null, null, null, null, 5, null, null, null, null],
        big: [1, 1, 1, 1, 1, 1, 1, 1, 1],
        small: [2, 2, 2, null, null, null, null, null, null],
      },
    });
    expect(d.rivals.map((r) => r.key)).toEqual(["big", "small"]);
    expect(d.rivals[0]?.top3).toBe(9);
  });

  it("reports the score change against the scan before", () => {
    const old = scanWith({
      id: "old",
      checkId: "c0",
      at: "2026-11-01T00:00:00Z",
      ranks: { own: [null, null, null, null, 5, null, null, null, null] },
    });
    const now = scanWith({ id: "new", checkId: "c1", ranks: { own: ALL1 } });
    const [d] = diagnose(tracker, dataFrom(old, now));
    expect(d?.scanId).toBe("new");
    expect(d?.change).toBeGreaterThan(50);
  });

  it("puts the weakest keyword first", () => {
    const strong = scanWith({
      id: "a",
      keyword: "strong",
      ranks: { own: ALL1 },
    });
    const weak = scanWith({
      id: "b",
      keyword: "weak",
      ranks: { own: [null, null, null, null, 9, null, null, null, null] },
    });
    const out = diagnose(tracker, dataFrom(strong, weak));
    expect(out.map((d) => d.keyword)).toEqual(["weak", "strong"]);
  });
});
