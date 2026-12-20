import { describe, expect, it } from "vitest";
import { scoreTrend } from "./scoreTrend";

describe("scoreTrend", () => {
  it("compares with the snapshot nearest to a month back", () => {
    const t = scoreTrend([
      { day: "2026-10-01", score: 40 },
      { day: "2026-11-18", score: 55 },
      { day: "2026-12-10", score: 60 },
      { day: "2026-12-20", score: 70 },
    ]);
    expect(t.latest?.score).toBe(70);
    expect(t.monthAgo?.day).toBe("2026-11-18");
    expect(t.change).toBe(15);
  });

  it("has no change when every snapshot is recent", () => {
    const t = scoreTrend([
      { day: "2026-12-15", score: 50 },
      { day: "2026-12-20", score: 52 },
    ]);
    expect(t.change).toBeNull();
    expect(t.latest?.score).toBe(52);
  });

  it("handles no history", () => {
    expect(scoreTrend([]).latest).toBeNull();
  });
});
