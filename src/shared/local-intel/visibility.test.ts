import { describe, expect, it } from "vitest";
import {
  checkTrend,
  latestPerKeyword,
  pointScore,
  scanMetrics,
  sectorOf,
} from "./visibility";
import type { IntelPoint, IntelScan } from "./types";

// 3x3 grid, row 0 north. Ranks laid out like the map.
function grid(ranks: Array<number | null>): IntelPoint[] {
  return ranks.map((rank, i) => ({
    id: `p${i}`,
    row: Math.floor(i / 3),
    col: i % 3,
    rank,
    status: "completed",
  }));
}

describe("pointScore", () => {
  it("pays most for the top and nothing for a miss", () => {
    expect(pointScore(1)).toBe(1);
    expect(pointScore(3)).toBe(0.7);
    expect(pointScore(8)).toBe(0.3);
    expect(pointScore(15)).toBe(0.12);
    expect(pointScore(null)).toBe(0);
    expect(pointScore(25)).toBe(0);
  });
});

describe("sectorOf", () => {
  it("names the compass direction and leaves the centre alone", () => {
    expect(sectorOf({ row: 1, col: 1 }, 3)).toBeNull();
    expect(sectorOf({ row: 0, col: 1 }, 3)).toBe("N");
    expect(sectorOf({ row: 0, col: 2 }, 3)).toBe("NE");
    expect(sectorOf({ row: 1, col: 2 }, 3)).toBe("E");
    expect(sectorOf({ row: 2, col: 2 }, 3)).toBe("SE");
    expect(sectorOf({ row: 2, col: 1 }, 3)).toBe("S");
    expect(sectorOf({ row: 2, col: 0 }, 3)).toBe("SW");
    expect(sectorOf({ row: 1, col: 0 }, 3)).toBe("W");
    expect(sectorOf({ row: 0, col: 0 }, 3)).toBe("NW");
  });
});

describe("scanMetrics", () => {
  it("reads coverage, top-3 share, rank and score off a grid", () => {
    const m = scanMetrics(grid([1, 2, null, 3, 1, null, 12, null, null]), 3);
    expect(m).toMatchObject({ done: 9, found: 5, top3: 4, centerRank: 1 });
    expect(m?.coverage).toBeCloseTo(5 / 9);
    expect(m?.top3Share).toBeCloseTo(4 / 9);
    expect(m?.avgRank).toBeCloseTo((1 + 2 + 3 + 1 + 12) / 5);
    expect(m?.avgRankAll).toBeCloseTo(
      (1 + 2 + 21 + 3 + 1 + 21 + 12 + 21 + 21) / 9,
    );
    expect(m?.score).toBe(
      Math.round(((1 + 0.85 + 0 + 0.7 + 1 + 0 + 0.12) / 9) * 100),
    );
  });

  it("splits the score into rings and compass sectors", () => {
    const m = scanMetrics(grid([1, 1, 1, null, 1, null, null, null, null]), 3);
    expect(m?.rings).toEqual([
      { ring: 0, done: 1, found: 1, top3: 1, score: 100 },
      { ring: 1, done: 8, found: 3, top3: 3, score: 38 },
    ]);
    const north = m?.sectors.find((s) => s.sector === "N");
    const south = m?.sectors.find((s) => s.sector === "S");
    expect(north?.score).toBe(100);
    expect(south?.score).toBe(0);
  });

  it("ignores points that haven't finished and returns null with none", () => {
    const pending = grid([1, 1, 1, 1, 1, 1, 1, 1, 1]).map((p) => ({
      ...p,
      status: "pending",
    }));
    expect(scanMetrics(pending, 3)).toBeNull();
    const half = [
      ...grid([1, 1, 1, 1, 1, 1, 1, 1, 1]).slice(0, 8),
      {
        ...grid([1])[0],
        id: "x",
        row: 2,
        col: 2,
        status: "failed",
        rank: null,
      },
    ];
    expect(scanMetrics(half, 3)?.done).toBe(8);
  });
});

describe("trend helpers", () => {
  const scan = (
    id: string,
    checkId: string,
    keyword: string,
    at: string,
    ranks: Array<number | null>,
  ): IntelScan => ({
    id,
    checkId,
    keyword,
    at,
    points: grid(ranks),
  });
  const strong = [1, 1, 1, 1, 1, 1, 1, 1, 1];
  const weak = [null, null, null, null, 5, null, null, null, null];
  const scans = [
    scan("a1", "c1", "ivf", "2026-11-01T00:00:00Z", weak),
    scan("a2", "c1", "clinic", "2026-11-01T00:00:00Z", weak),
    scan("b1", "c2", "ivf", "2026-12-01T00:00:00Z", strong),
    scan("b2", "c2", "clinic", "2026-12-01T00:00:00Z", weak),
  ];

  it("averages the keywords of each check, oldest first", () => {
    const trend = checkTrend(scans, 3);
    expect(trend.map((t) => t.checkId)).toEqual(["c1", "c2"]);
    expect(trend[0].score).toBeLessThan(trend[1].score);
    expect(trend[1].keywords).toBe(2);
  });

  it("picks each keyword's newest scan and the one before", () => {
    const picks = latestPerKeyword(scans);
    const ivf = picks.find((p) => p.keyword === "ivf");
    expect(ivf?.latest.id).toBe("b1");
    expect(ivf?.before?.id).toBe("a1");
  });
});
