import { describe, expect, it } from "vitest";
import {
  combineTotals,
  mergeDaily,
  totalsFromDaily,
} from "./combineProperties";

describe("combineProperties", () => {
  it("weights position by impressions", () => {
    const totals = totalsFromDaily([
      { date: "2026-12-01", clicks: 1, impressions: 100, position: 2 },
      { date: "2026-12-02", clicks: 3, impressions: 300, position: 6 },
    ]);
    expect(totals.clicks).toBe(4);
    expect(totals.impressions).toBe(400);
    expect(totals.position).toBeCloseTo(5);
    expect(totals.ctr).toBeCloseTo(0.01);
  });

  it("merges daily rows from several properties by date", () => {
    const merged = mergeDaily([
      [{ date: "2026-12-02", clicks: 2, impressions: 20, position: 1 }],
      [
        { date: "2026-12-01", clicks: 1, impressions: 10, position: 1 },
        { date: "2026-12-02", clicks: 5, impressions: 50, position: 1 },
      ],
    ]);
    expect(merged).toEqual([
      { date: "2026-12-01", clicks: 1, impressions: 10 },
      { date: "2026-12-02", clicks: 7, impressions: 70 },
    ]);
  });

  it("returns zeros when there is no data", () => {
    expect(combineTotals([])).toEqual({ clicks: 0, impressions: 0, ctr: 0 });
    expect(totalsFromDaily([]).position).toBe(0);
  });
});
