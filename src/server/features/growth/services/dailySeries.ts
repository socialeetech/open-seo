import { Ga4ConnectionRepository } from "@/server/features/ga4/repositories/Ga4ConnectionRepository";
import {
  AI_REFERRAL_SOURCE_PATTERN,
  organicFilter,
} from "@/server/features/ga4/services/Ga4ReportDefinitions";
import { normalizeGa4Response } from "@/server/features/ga4/services/Ga4ReportNormalization";
import { GscService } from "@/server/features/gsc/services/GscService";
import {
  createGa4DataClient,
  type Ga4RunReportRequest,
} from "@/server/lib/ga4Client";
import {
  normaliseDate,
  type DayPoint,
  type Series,
} from "@/shared/growth/growth";

// Four months of day-by-day numbers for the four metrics a target can use.
// Each source is read on its own, so a missing connection leaves only its own
// metrics empty.

function request(
  start: string,
  end: string,
  metric: "sessions" | "activeUsers" | "keyEvents",
  filter: unknown,
): Ga4RunReportRequest {
  return {
    dateRanges: [{ startDate: start, endDate: end }],
    dimensions: [{ name: "date" }],
    metrics: [{ name: metric }],
    dimensionFilter: filter,
    offset: "0",
    limit: "1000",
    orderBys: [{ dimension: { dimensionName: "date" } }],
    keepEmptyRows: false,
    returnPropertyQuota: true,
  };
}

const aiFilter = {
  filter: {
    fieldName: "sessionSource",
    stringFilter: {
      matchType: "PARTIAL_REGEXP",
      value: AI_REFERRAL_SOURCE_PATTERN,
      caseSensitive: false,
    },
  },
};

async function gsc(
  projectId: string,
  start: string,
  end: string,
): Promise<DayPoint[] | null> {
  try {
    const result = await GscService.getPerformance({
      projectId,
      dimensions: ["date"],
      startDate: start,
      endDate: end,
      rowLimit: 400,
    });
    return result.rows.flatMap((row) => {
      const date = row.keys?.[0];
      return date ? [{ date, value: row.clicks }] : [];
    });
  } catch {
    return null;
  }
}

type Ga4Source = {
  connectedByUserId: string;
  ga4AccountId: string;
  propertyId: string;
};

async function ga4(projectId: string, start: string, end: string) {
  const connection = await Ga4ConnectionRepository.getByProjectId(projectId);
  return connection
    ? ga4For(connection, start, end)
    : { all: null, organic: null, ai: null };
}

async function ga4For(connection: Ga4Source, start: string, end: string) {
  const empty = { all: null, organic: null, ai: null } as const;
  try {
    const client = createGa4DataClient({
      userId: connection.connectedByUserId,
      ga4AccountId: connection.ga4AccountId,
      propertyId: connection.propertyId,
    });
    const asks = [
      request(start, end, "sessions", undefined),
      request(start, end, "activeUsers", organicFilter()),
      request(start, end, "sessions", aiFilter),
    ];
    const reports = await Promise.all(
      asks.map(async (ask) => {
        const metric = ask.metrics[0]?.name ?? "sessions";
        const normalized = normalizeGa4Response(
          await client.runReport(ask),
          ask,
        );
        return normalized.rows.flatMap((row) => {
          const date = row.date;
          const value = row[metric];
          return typeof date === "string" && typeof value === "number"
            ? [{ date: normaliseDate(date), value }]
            : [];
        });
      }),
    );
    return {
      all: reports[0] ?? [],
      organic: reports[1] ?? [],
      ai: reports[2] ?? [],
    };
  } catch {
    return empty;
  }
}

export async function readDailySeries(
  projectId: string,
  start: string,
  end: string,
): Promise<Series> {
  const [clicks, analytics] = await Promise.all([
    gsc(projectId, start, end),
    ga4(projectId, start, end),
  ]);
  return {
    organic_clicks: clicks,
    organic_visitors: analytics.organic,
    website_visits: analytics.all,
    ai_visits: analytics.ai,
  };
}

/** Key events (leads, sales) per day, for the month-on-month table. */
export async function readKeyEvents(
  projectId: string,
  start: string,
  end: string,
): Promise<DayPoint[] | null> {
  const connection = await Ga4ConnectionRepository.getByProjectId(projectId);
  return connection ? readKeyEventsFor(connection, start, end) : null;
}

export async function readKeyEventsFor(
  connection: Ga4Source,
  start: string,
  end: string,
): Promise<DayPoint[] | null> {
  try {
    const client = createGa4DataClient({
      userId: connection.connectedByUserId,
      ga4AccountId: connection.ga4AccountId,
      propertyId: connection.propertyId,
    });
    const ask = request(start, end, "keyEvents", undefined);
    const normalized = normalizeGa4Response(await client.runReport(ask), ask);
    return normalized.rows.flatMap((row) => {
      const date = row.date;
      const value = row.keyEvents;
      return typeof date === "string" && typeof value === "number"
        ? [{ date: normaliseDate(date), value }]
        : [];
    });
  } catch {
    return null;
  }
}

/** The same four daily series for one further Analytics property. */
export async function readPropertySeries(
  connection: Ga4Source,
  start: string,
  end: string,
) {
  const [analytics, keyEvents] = await Promise.all([
    ga4For(connection, start, end),
    readKeyEventsFor(connection, start, end),
  ]);
  return {
    website_visits: analytics.all,
    organic_visitors: analytics.organic,
    ai_visits: analytics.ai,
    key_events: keyEvents,
  };
}
