import { sort } from "remeda";
import { GscService } from "@/server/features/gsc/services/GscService";
import {
  runPageReports,
  type Ga4Row,
  type PageReportResult,
  type PageReportSpec,
} from "@/server/features/ga4/services/Ga4PageBatch";
import {
  allOf,
  dimensionEquals,
  isoFromGaDate,
  pageFilter,
} from "@/server/features/ga4/services/Ga4PageFilters";
import {
  settle,
  type SourceStatus,
} from "@/server/features/seo-lab/services/PageInsightsService";
import { pageKey } from "@/shared/page-key";
import { summariseReferrers } from "@/shared/page-deep-dive/referrers";

// One page, studied from every side Analytics and Search Console allow:
// the daily lines, how people arrive, how long they stay, who sends them,
// where they go next. Every read stands alone, so a missing source blanks its
// own part of the screen and nothing else.

const num = (value: string | number | null | undefined) => Number(value ?? 0);
const str = (value: string | number | null | undefined) => String(value ?? "");

function statusOf(results: PageReportResult[]): SourceStatus {
  const failed = results.find((r) => !r.ok);
  if (failed && !failed.ok && results.every((r) => !r.ok)) {
    return { state: "error", message: failed.message };
  }
  return { state: "ok" };
}

const rowsOf = (result: PageReportResult | undefined): Ga4Row[] | null =>
  result?.ok ? result.rows : null;

type Visits = {
  sessions: number;
  engaged: number;
  keyEvents: number;
  seconds: number;
};

const emptyVisits = (): Visits => ({
  sessions: 0,
  engaged: 0,
  keyEvents: 0,
  seconds: 0,
});

function visitRow(row: Ga4Row) {
  const sessions = num(row.sessions);
  return {
    sessions,
    engaged: num(row.engagedSessions),
    keyEvents: num(row.keyEvents),
    seconds: num(row.averageSessionDuration) * sessions,
  };
}

function breakdown(rows: Ga4Row[], field: string) {
  const total = rows.reduce((sum, r) => sum + num(r.sessions), 0);
  return rows
    .map((row) => {
      const v = visitRow(row);
      return {
        name: str(row[field]) || "(not set)",
        sessions: v.sessions,
        share: total > 0 ? v.sessions / total : 0,
        engagementRate: v.sessions > 0 ? v.engaged / v.sessions : null,
        avgSeconds: v.sessions > 0 ? v.seconds / v.sessions : null,
        keyEvents: v.keyEvents,
      };
    })
    .filter((r) => r.sessions > 0);
}

function sumVisits(rows: Ga4Row[]): Visits {
  const total = emptyVisits();
  for (const row of rows) {
    const v = visitRow(row);
    total.sessions += v.sessions;
    total.engaged += v.engaged;
    total.keyEvents += v.keyEvents;
    total.seconds += v.seconds;
  }
  return total;
}

const VISIT_METRICS = [
  "sessions",
  "engagedSessions",
  "averageSessionDuration",
  "keyEvents",
];
const PAGE_METRICS = [
  "screenPageViews",
  "activeUsers",
  "userEngagementDuration",
  "keyEvents",
];

async function readSearch(projectId: string, url: string, days: number) {
  const range = days > 28 ? "last_3_months" : "last_28_days";
  const filter = [
    { dimension: "page", operator: "equals", expression: url },
  ] as const;
  const [daily, devices] = await Promise.all([
    settle(() =>
      GscService.getPerformance({
        projectId,
        dimensions: ["date"],
        dateRange: range,
        filters: [...filter],
        rowLimit: 400,
        dataState: "final",
      }),
    ),
    settle(() =>
      GscService.getPerformance({
        projectId,
        dimensions: ["device"],
        dateRange: range,
        filters: [...filter],
        rowLimit: 10,
        dataState: "final",
      }),
    ),
  ]);
  const dailyRows = (daily.value?.rows ?? []).flatMap((r) =>
    r.keys?.[0]
      ? [
          {
            date: r.keys[0],
            clicks: r.clicks,
            impressions: r.impressions,
            position: r.position ?? null,
          },
        ]
      : [],
  );
  const clicks = dailyRows.reduce((s, d) => s + d.clicks, 0);
  const impressions = dailyRows.reduce((s, d) => s + d.impressions, 0);
  const weighted = dailyRows.reduce(
    (s, d) => s + (d.position ?? 0) * d.impressions,
    0,
  );
  return {
    status: daily.status,
    daily: dailyRows,
    totals: {
      clicks,
      impressions,
      position: impressions > 0 ? weighted / impressions : null,
    },
    devices: (devices.value?.rows ?? []).flatMap((r) =>
      r.keys?.[0]
        ? [{ device: r.keys[0], clicks: r.clicks, impressions: r.impressions }]
        : [],
    ),
  };
}

async function readTraffic(projectId: string, url: string, days: number) {
  const page = (field: string, extra: unknown[] = []) =>
    pageFilter(field, url, extra);
  const specs: PageReportSpec[] = [
    {
      dimensions: ["date"],
      metrics: PAGE_METRICS,
      dimensionFilter: page("pagePath"),
      limit: 400,
    },
    {
      dimensions: ["date"],
      metrics: ["sessions"],
      dimensionFilter: page("landingPage"),
      limit: 400,
    },
    {
      dimensions: ["sessionDefaultChannelGroup"],
      metrics: VISIT_METRICS,
      dimensionFilter: page("landingPage"),
      orderMetric: "sessions",
      limit: 20,
    },
    {
      dimensions: ["sessionSourceMedium"],
      metrics: VISIT_METRICS,
      dimensionFilter: page("landingPage"),
      orderMetric: "sessions",
      limit: 12,
    },
    {
      dimensions: ["eventName"],
      metrics: ["eventCount"],
      dimensionFilter: page("pagePath", [
        dimensionEquals("eventName", "scroll"),
      ]),
      limit: 5,
    },
    {
      dimensions: ["eventName"],
      metrics: ["keyEvents"],
      dimensionFilter: page("pagePath"),
      metricFilter: {
        filter: {
          fieldName: "keyEvents",
          numericFilter: {
            operation: "GREATER_THAN",
            value: { doubleValue: 0 },
          },
        },
      },
      orderMetric: "keyEvents",
      limit: 10,
    },
  ];
  const { range, results } = await runPageReports(projectId, days, specs);
  const [daily, landingDaily, channels, sources, scroll, leads] = results;
  const landings = new Map(
    (rowsOf(landingDaily) ?? []).flatMap((r) => {
      const date = isoFromGaDate(r.date);
      return date ? [[date, num(r.sessions)] as const] : [];
    }),
  );
  const series = (rowsOf(daily) ?? []).flatMap((r) => {
    const date = isoFromGaDate(r.date);
    return date
      ? [
          {
            date,
            views: num(r.screenPageViews),
            users: num(r.activeUsers),
            seconds: num(r.userEngagementDuration),
            keyEvents: num(r.keyEvents),
            landings: landings.get(date) ?? 0,
          },
        ]
      : [];
  });
  const channelRows = rowsOf(channels);
  const landing = channelRows ? sumVisits(channelRows) : null;
  const organic = channelRows
    ? sumVisits(
        channelRows.filter(
          (r) => str(r.sessionDefaultChannelGroup) === "Organic Search",
        ),
      )
    : null;
  const views = series.reduce((s, d) => s + d.views, 0);
  const users = series.reduce((s, d) => s + d.users, 0);
  const seconds = series.reduce((s, d) => s + d.seconds, 0);
  const scrollEvents = rowsOf(scroll);
  return {
    status: statusOf(results),
    range,
    daily: series,
    page: {
      views,
      users,
      avgSeconds: users > 0 ? seconds / users : null,
      keyEvents: series.reduce((s, d) => s + d.keyEvents, 0),
    },
    landing: landing
      ? {
          sessions: landing.sessions,
          engagementRate:
            landing.sessions > 0 ? landing.engaged / landing.sessions : null,
          avgSeconds:
            landing.sessions > 0 ? landing.seconds / landing.sessions : null,
          keyEvents: landing.keyEvents,
        }
      : null,
    organic:
      organic && organic.sessions > 0
        ? {
            sessions: organic.sessions,
            engaged: organic.engaged,
            engagementRate: organic.engaged / organic.sessions,
            keyEvents: organic.keyEvents,
          }
        : null,
    channels: breakdown(channelRows ?? [], "sessionDefaultChannelGroup"),
    sources: breakdown(rowsOf(sources) ?? [], "sessionSourceMedium"),
    // GA4's scroll event fires once per page view at 90%. null: not recorded.
    scrollRate:
      scrollEvents && scrollEvents.length > 0 && views > 0
        ? Math.min(1, num(scrollEvents[0]?.eventCount) / views)
        : null,
    leadEvents: (rowsOf(leads) ?? []).map((r) => ({
      event: str(r.eventName),
      count: num(r.keyEvents),
    })),
  };
}

async function getTraffic(projectId: string, url: string, days: number) {
  const [search, ga] = await Promise.all([
    readSearch(projectId, url, days),
    settle(() => readTraffic(projectId, url, days)),
  ]);
  return { days, search, ga: { status: ga.status, data: ga.value } };
}

async function readJourney(projectId: string, url: string, days: number) {
  const parsed = new URL(url);
  const selfKey = pageKey(url) ?? url;
  const ownHost = parsed.hostname.replace(/^www\./, "");
  const page = (field: string, extra: unknown[] = []) =>
    pageFilter(field, url, extra);
  const people = (field: string): PageReportSpec => ({
    dimensions: [field],
    metrics: PAGE_METRICS,
    dimensionFilter: page("pagePath"),
    orderMetric: "screenPageViews",
    limit: 10,
  });
  const specs: PageReportSpec[] = [
    {
      dimensions: ["pageReferrer"],
      metrics: ["screenPageViews"],
      dimensionFilter: page("pagePath"),
      orderMetric: "screenPageViews",
      limit: 250,
    },
    {
      dimensions: ["pageReferrer", "pagePath"],
      metrics: ["screenPageViews"],
      dimensionFilter: allOf(
        {
          filter: {
            fieldName: "pageReferrer",
            stringFilter: {
              matchType: "CONTAINS",
              value: `${ownHost}${parsed.pathname.replace(/\/+$/, "")}`,
              caseSensitive: false,
            },
          },
        },
        {
          filter: {
            fieldName: "hostName",
            inListFilter: { values: [ownHost, `www.${ownHost}`] },
          },
        },
      ),
      orderMetric: "screenPageViews",
      limit: 400,
    },
    people("deviceCategory"),
    people("country"),
    people("newVsReturning"),
  ];
  const { results } = await runPageReports(projectId, days, specs);
  const [referrers, next, devices, countries, returning] = results;
  const summary = summariseReferrers(
    (rowsOf(referrers) ?? []).map((r) => ({
      referrer: str(r.pageReferrer),
      views: num(r.screenPageViews),
    })),
    ownHost,
    selfKey,
  );
  // People who went on from this page: views whose referrer is this page.
  const onward = new Map<string, number>();
  for (const r of rowsOf(next) ?? []) {
    const from = pageKey(str(r.pageReferrer));
    const to = pageKey(str(r.pagePath), ownHost);
    if (from !== selfKey || !to || to === selfKey) continue;
    onward.set(to, (onward.get(to) ?? 0) + num(r.screenPageViews));
  }
  const split = (rows: Ga4Row[] | null, field: string) =>
    (rows ?? []).map((r) => {
      const users = num(r.activeUsers);
      return {
        name: str(r[field]) || "(not set)",
        views: num(r.screenPageViews),
        users,
        avgSeconds: users > 0 ? num(r.userEngagementDuration) / users : null,
        keyEvents: num(r.keyEvents),
      };
    });
  return {
    status: statusOf(results),
    referrers: summary,
    onward: sort(
      [...onward].map(([key, views]) => ({ key, views })),
      (a, b) => b.views - a.views,
    ).slice(0, 12),
    devices: split(rowsOf(devices), "deviceCategory"),
    countries: split(rowsOf(countries), "country"),
    returning: split(rowsOf(returning), "newVsReturning"),
  };
}

async function getJourney(projectId: string, url: string, days: number) {
  const journey = await settle(() => readJourney(projectId, url, days));
  return { days, status: journey.status, data: journey.value };
}

export const PageDeepDiveService = { getTraffic, getJourney };
