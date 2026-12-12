import { describe, expect, it } from "vitest";
import {
  groupChange,
  normalizePageUrl,
  resolveWindows,
  testMinusControl,
  totalsForUrls,
} from "./experimentReadout";

describe("totalsForUrls", () => {
  it("folds www, trailing slash and campaign-tagged copies into one page", () => {
    const rows = [
      {
        keys: ["https://www.example.com/a/"],
        clicks: 10,
        impressions: 100,
        position: 5,
      },
      {
        keys: ["https://example.com/a?utm_source=gbp"],
        clicks: 2,
        impressions: 100,
        position: 15,
      },
      {
        keys: ["https://example.com/other"],
        clicks: 99,
        impressions: 999,
        position: 1,
      },
    ];
    const totals = totalsForUrls(rows, ["https://example.com/a"]);
    expect(totals).toEqual({
      pages: 1,
      clicks: 12,
      impressions: 200,
      position: 10,
    });
    expect(normalizePageUrl("https://www.example.com/a/")).toBe(
      "example.com/a",
    );
  });
});

describe("resolveWindows", () => {
  it("uses same-length windows and cuts the after window at the last data day", () => {
    const windows = resolveWindows({
      startDate: "2026-11-01",
      windowDays: 56,
      lastDataDay: "2026-11-20",
    });
    expect(windows).toMatchObject({
      complete: false,
      postDays: 20,
      post: { startDate: "2026-11-01", endDate: "2026-11-20" },
      pre: { startDate: "2026-10-12", endDate: "2026-10-31" },
    });
  });

  it("returns null before any after-day has final data", () => {
    expect(
      resolveWindows({
        startDate: "2026-12-05",
        windowDays: 56,
        lastDataDay: "2026-12-03",
      }),
    ).toBeNull();
  });
});

describe("testMinusControl", () => {
  it("subtracts the control's movement so a site-wide dip doesn't count against the test", () => {
    const test = groupChange(
      { pages: 1, clicks: 100, impressions: 1000, position: 10 },
      { pages: 1, clicks: 90, impressions: 1000, position: 8 },
    );
    const control = groupChange(
      { pages: 2, clicks: 200, impressions: 2000, position: 12 },
      { pages: 2, clicks: 160, impressions: 2000, position: 12 },
    );
    expect(testMinusControl("clicks", test, control)).toBeCloseTo(10);
    expect(testMinusControl("position", test, control)).toBeCloseTo(-2);
    expect(testMinusControl("clicks", test, null)).toBeNull();
  });
});
