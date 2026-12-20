import type { GbpInsights, GbpMetric } from "./types";

// "How people found and used the profile", added up across profiles. Search
// and Maps views are separate metrics in Google's data; we show them as one.

export type ProfileTotals = {
  views: number;
  calls: number;
  websiteClicks: number;
  directions: number;
};

const VIEW_METRICS: GbpMetric[] = [
  "BUSINESS_IMPRESSIONS_DESKTOP_MAPS",
  "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH",
  "BUSINESS_IMPRESSIONS_MOBILE_MAPS",
  "BUSINESS_IMPRESSIONS_MOBILE_SEARCH",
];

export const EMPTY_TOTALS: ProfileTotals = {
  views: 0,
  calls: 0,
  websiteClicks: 0,
  directions: 0,
};

function sumDays(
  insights: GbpInsights,
  metric: GbpMetric,
  from: string,
  to: string,
): number {
  return (insights.daily[metric] ?? [])
    .filter((day) => day.date >= from && day.date <= to)
    .reduce((sum, day) => sum + day.value, 0);
}

/** Totals for the days from `from` to `to`, both YYYY-MM-DD and inclusive. */
export function totalsBetween(
  insights: GbpInsights,
  from: string,
  to: string,
): ProfileTotals {
  return {
    views: VIEW_METRICS.reduce(
      (sum, metric) => sum + sumDays(insights, metric, from, to),
      0,
    ),
    calls: sumDays(insights, "CALL_CLICKS", from, to),
    websiteClicks: sumDays(insights, "WEBSITE_CLICKS", from, to),
    directions: sumDays(insights, "BUSINESS_DIRECTION_REQUESTS", from, to),
  };
}

export function addTotals(a: ProfileTotals, b: ProfileTotals): ProfileTotals {
  return {
    views: a.views + b.views,
    calls: a.calls + b.calls,
    websiteClicks: a.websiteClicks + b.websiteClicks,
    directions: a.directions + b.directions,
  };
}

/** One number per day for a field of ProfileTotals, so months can be built. */
export function dailyField(
  insights: GbpInsights,
  field: keyof ProfileTotals,
): Array<{ date: string; value: number }> {
  const metrics: GbpMetric[] =
    field === "views"
      ? VIEW_METRICS
      : field === "calls"
        ? ["CALL_CLICKS"]
        : field === "websiteClicks"
          ? ["WEBSITE_CLICKS"]
          : ["BUSINESS_DIRECTION_REQUESTS"];
  const byDate = new Map<string, number>();
  for (const metric of metrics) {
    for (const day of insights.daily[metric] ?? []) {
      byDate.set(day.date, (byDate.get(day.date) ?? 0) + day.value);
    }
  }
  return [...byDate].map(([date, value]) => ({ date, value }));
}
