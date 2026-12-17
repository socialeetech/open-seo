import { describe, expect, it } from "vitest";
import { addTotals, totalsBetween } from "./totals";
import type { GbpInsights, GbpMetric } from "./types";

const ZERO: GbpInsights["totals"] = {
  BUSINESS_IMPRESSIONS_DESKTOP_MAPS: 0,
  BUSINESS_IMPRESSIONS_DESKTOP_SEARCH: 0,
  BUSINESS_IMPRESSIONS_MOBILE_MAPS: 0,
  BUSINESS_IMPRESSIONS_MOBILE_SEARCH: 0,
  CALL_CLICKS: 0,
  WEBSITE_CLICKS: 0,
  BUSINESS_DIRECTION_REQUESTS: 0,
  BUSINESS_CONVERSATIONS: 0,
  BUSINESS_BOOKINGS: 0,
};

function insights(
  daily: Partial<Record<GbpMetric, Array<{ date: string; value: number }>>>,
): GbpInsights {
  return {
    start: "",
    end: "",
    totals: ZERO,
    daily: {
      BUSINESS_IMPRESSIONS_DESKTOP_MAPS:
        daily.BUSINESS_IMPRESSIONS_DESKTOP_MAPS ?? [],
      BUSINESS_IMPRESSIONS_DESKTOP_SEARCH:
        daily.BUSINESS_IMPRESSIONS_DESKTOP_SEARCH ?? [],
      BUSINESS_IMPRESSIONS_MOBILE_MAPS:
        daily.BUSINESS_IMPRESSIONS_MOBILE_MAPS ?? [],
      BUSINESS_IMPRESSIONS_MOBILE_SEARCH:
        daily.BUSINESS_IMPRESSIONS_MOBILE_SEARCH ?? [],
      CALL_CLICKS: daily.CALL_CLICKS ?? [],
      WEBSITE_CLICKS: daily.WEBSITE_CLICKS ?? [],
      BUSINESS_DIRECTION_REQUESTS: daily.BUSINESS_DIRECTION_REQUESTS ?? [],
      BUSINESS_CONVERSATIONS: daily.BUSINESS_CONVERSATIONS ?? [],
      BUSINESS_BOOKINGS: daily.BUSINESS_BOOKINGS ?? [],
    },
  };
}

describe("totalsBetween", () => {
  const data = insights({
    BUSINESS_IMPRESSIONS_DESKTOP_SEARCH: [
      { date: "2026-12-01", value: 10 },
      { date: "2026-12-10", value: 5 },
    ],
    BUSINESS_IMPRESSIONS_MOBILE_MAPS: [{ date: "2026-12-10", value: 7 }],
    CALL_CLICKS: [{ date: "2026-12-10", value: 2 }],
  });
  it("adds search and maps views inside the window only", () => {
    expect(totalsBetween(data, "2026-12-05", "2026-12-15")).toEqual({
      views: 12,
      calls: 2,
      websiteClicks: 0,
      directions: 0,
    });
  });
  it("adds profiles together", () => {
    const one = totalsBetween(data, "2026-12-01", "2026-12-15");
    expect(addTotals(one, one).views).toBe(44);
  });
});
