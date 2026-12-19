import { describe, expect, it } from "vitest";
import { BACKFILL_DAYS, mergeGsc, nextRange, topPerDay } from "./historyPlan";
import { addDays } from "./windows";

const LAST = "2026-12-17";

describe("nextRange", () => {
  it("starts with the newest stretch when nothing is stored", () => {
    expect(nextRange(null, "gsc", LAST)).toEqual({
      start: addDays(LAST, -13),
      end: LAST,
    });
    expect(nextRange(null, "ga4", LAST)?.start).toBe(addDays(LAST, -27));
  });

  it("catches up on new days first, with a small overlap", () => {
    const range = nextRange(
      { oldestDay: addDays(LAST, -40), newestDay: addDays(LAST, -5) },
      "gsc",
      LAST,
    );
    expect(range?.start).toBe(addDays(LAST, -7));
    expect(range?.end).toBe(LAST);
  });

  it("then walks back in time until the target depth", () => {
    const oldest = addDays(LAST, -30);
    const range = nextRange(
      { oldestDay: oldest, newestDay: LAST },
      "gsc",
      LAST,
    );
    expect(range?.end).toBe(addDays(oldest, -1));
    expect(range?.start).toBe(addDays(oldest, -14));
  });

  it("clips the last backfill stretch at the target and then stops", () => {
    const target = addDays(LAST, -(BACKFILL_DAYS - 1));
    const near = nextRange(
      { oldestDay: addDays(target, 5), newestDay: LAST },
      "gsc",
      LAST,
    );
    expect(near?.start).toBe(target);
    expect(
      nextRange({ oldestDay: target, newestDay: LAST }, "gsc", LAST),
    ).toBeNull();
  });
});

describe("row trimming and merging", () => {
  it("keeps only the busiest rows per day", () => {
    const rows = Array.from({ length: 300 }, (_, i) => ({
      day: "2026-12-01",
      n: i,
    }));
    const kept = topPerDay(rows, (r) => r.n);
    expect(kept).toHaveLength(250);
    expect(Math.min(...kept.map((r) => r.n))).toBe(50);
  });

  it("merges the same page seen under two spellings, weighting position", () => {
    const merged = mergeGsc([
      { day: "d", key: "/a", clicks: 1, impressions: 100, position: 2 },
      { day: "d", key: "/a", clicks: 3, impressions: 300, position: 6 },
      { day: "d", key: "/b", clicks: 0, impressions: 0, position: 9 },
    ]);
    const a = merged.find((r) => r.key === "/a");
    expect(a?.clicks).toBe(4);
    expect(a?.impressions).toBe(400);
    expect(a?.position).toBeCloseTo(5);
    expect(merged).toHaveLength(2);
  });
});
