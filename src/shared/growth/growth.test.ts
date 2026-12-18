import { describe, expect, it } from "vitest";
import {
  addDays,
  changePct,
  monthlyTotals,
  normaliseDate,
  progressOf,
  windowTotal,
  type DayPoint,
} from "./growth";

const run = (from: string, to: string, value: number): DayPoint[] => {
  const out: DayPoint[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push({ date: d, value });
  return out;
};

describe("growth", () => {
  it("rolls days into calendar months and projects the current one", () => {
    const points = [
      ...run("2026-10-01", "2026-10-31", 10),
      ...run("2026-11-01", "2026-11-30", 20),
      ...run("2026-12-01", "2026-12-15", 30),
    ];
    const months = monthlyTotals(points, "2026-12-16", 3);
    expect(months.map((m) => m.value)).toEqual([310, 600, 450]);
    expect(months[2]?.partial).toBe(true);
    expect(months[2]?.pace).toBe(930);
    expect(months[1]?.partial).toBe(false);
    expect(changePct(310, 600)).toBe(93.5);
    expect(changePct(0, 5)).toBeNull();
  });

  it("reads GA4 dates", () => {
    expect(normaliseDate("20261218")).toBe("2026-12-18");
  });

  it("sums a trailing window", () => {
    const points = run("2026-12-01", "2026-12-10", 5);
    expect(windowTotal(points, "2026-12-10", 3)).toBe(15);
  });

  it("scores a target against where it started and the date", () => {
    const points = run("2026-11-01", "2026-12-17", 100);
    const t = {
      metric: "organic_clicks" as const,
      target: 6000,
      startValue: 2000,
      createdOn: "2026-11-17",
      dueDate: "2027-01-17",
    };
    const p = progressOf(t, points, "2026-12-18");
    expect(p.current).toBe(3000);
    expect(p.percent).toBe(25);
    expect(p.left).toBe(3000);
    expect(p.status).toBe("behind");
    expect(
      progressOf({ ...t, dueDate: null }, points, "2026-12-18").status,
    ).toBe("open");
    expect(
      progressOf({ ...t, target: 2500 }, points, "2026-12-18").status,
    ).toBe("reached");
    expect(progressOf(t, null, "2026-12-18").status).toBe("no_data");
  });
});
