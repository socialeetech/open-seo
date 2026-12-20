import { describe, expect, it } from "vitest";
import { averageChange, summarizeScores } from "./scoreSummary";

const p = (...history: Array<[string, number]>) => ({
  history: history.map(([day, score]) => ({ day, score })),
});

describe("summarizeScores", () => {
  it("counts scored profiles, the average and the weak ones", () => {
    const s = summarizeScores([
      p(["2026-12-20", 80]),
      p(["2026-12-20", 40]),
      p(),
    ]);
    expect(s).toMatchObject({ total: 3, scored: 2, average: 60, weak: 1 });
  });

  it("compares only profiles that have a month-old score", () => {
    const change = averageChange([
      p(["2026-11-20", 50], ["2026-12-20", 70]),
      p(["2026-12-20", 10]),
    ]);
    expect(change).toBe(20);
  });

  it("has no change without history", () => {
    expect(averageChange([p(["2026-12-20", 70])])).toBeNull();
  });
});
