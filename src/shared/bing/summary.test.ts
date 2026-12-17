import { describe, expect, it } from "vitest";
import { parseBingDate, summarizeBing } from "./summary";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 17);
const at = (daysAgo: number) => `/Date(${NOW - daysAgo * DAY}-0700)/`;

describe("parseBingDate", () => {
  it("reads WCF dates with and without an offset", () => {
    expect(parseBingDate("/Date(1399100400000)/")).toBe(1399100400000);
    expect(parseBingDate("/Date(1399014000000-0700)/")).toBe(1399014000000);
    expect(parseBingDate("nope")).toBeNull();
  });
});

describe("summarizeBing", () => {
  it("compares the last window with the one before and ranks queries", () => {
    const summary = summarizeBing({
      now: NOW,
      days: 28,
      traffic: {
        d: [
          { Clicks: 2, Impressions: 100, Date: at(3) },
          { Clicks: 1, Impressions: 50, Date: at(10) },
          { Clicks: 4, Impressions: 40, Date: at(40) },
          { Clicks: 9, Impressions: 9, Date: at(90) },
        ],
      },
      queries: {
        d: [
          {
            Query: "d2c meaning",
            Clicks: 3,
            Impressions: 400,
            AvgImpressionPosition: 4,
            Date: at(5),
          },
          {
            Query: "d2c meaning",
            Clicks: 0,
            Impressions: 100,
            AvgImpressionPosition: 9,
            Date: at(12),
          },
          {
            Query: "d2c agency",
            Clicks: 1,
            Impressions: 20,
            AvgImpressionPosition: 12,
            Date: at(6),
          },
          {
            Query: "old",
            Clicks: 50,
            Impressions: 500,
            AvgImpressionPosition: 1,
            Date: at(60),
          },
        ],
      },
      pages: { d: [] },
    });
    expect(summary.current).toEqual({ clicks: 3, impressions: 150 });
    expect(summary.previous).toEqual({ clicks: 4, impressions: 40 });
    expect(summary.queries.map((q) => q.label)).toEqual([
      "d2c meaning",
      "d2c agency",
    ]);
    expect(summary.queries[0]).toMatchObject({
      clicks: 3,
      impressions: 500,
      position: 5,
    });
    expect(summary.pages).toEqual([]);
  });

  it("returns zeros for a response it cannot read", () => {
    const summary = summarizeBing({
      now: NOW,
      days: 28,
      traffic: 5,
      queries: null,
      pages: "x",
    });
    expect(summary.current).toEqual({ clicks: 0, impressions: 0 });
    expect(summary.queries).toEqual([]);
  });
});
