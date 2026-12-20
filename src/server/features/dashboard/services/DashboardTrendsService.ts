import { GscService } from "@/server/features/gsc/services/GscService";
import { GscNotConnectedError } from "@/server/lib/gscErrors";
import {
  compareRows,
  strikingDistance,
  type TrendRow,
} from "@/shared/dashboard/trends";
import { addDays } from "@/shared/growth/growth";
import { GSC_DATA_LAG_DAYS } from "@/server/features/gsc/searchAnalytics";

// New, rising, falling and lost searches and pages: the last 28 days of
// Search Console against the 28 before. Four reads, nothing stored.

const WINDOW = 28;
const ROWS = 5000;

async function rowsFor(
  projectId: string,
  dimension: "query" | "page",
  start: string,
  end: string,
): Promise<TrendRow[]> {
  const result = await GscService.getPerformance({
    projectId,
    dimensions: [dimension],
    startDate: start,
    endDate: end,
    rowLimit: ROWS,
  });
  return result.rows.flatMap((row) => {
    const key = row.keys?.[0];
    return key
      ? [
          {
            key,
            clicks: row.clicks,
            impressions: row.impressions,
            position: row.position ?? 0,
          },
        ]
      : [];
  });
}

async function get(projectId: string) {
  const end = addDays(
    new Date().toISOString().slice(0, 10),
    -GSC_DATA_LAG_DAYS,
  );
  const start = addDays(end, -(WINDOW - 1));
  const prevEnd = addDays(start, -1);
  const prevStart = addDays(prevEnd, -(WINDOW - 1));
  try {
    const [queries, prevQueries, pages, prevPages] = await Promise.all([
      rowsFor(projectId, "query", start, end),
      rowsFor(projectId, "query", prevStart, prevEnd),
      rowsFor(projectId, "page", start, end),
      rowsFor(projectId, "page", prevStart, prevEnd),
    ]);
    return {
      connected: true as const,
      window: { start, end, prevStart, prevEnd, days: WINDOW },
      queries: compareRows(queries, prevQueries),
      pages: compareRows(pages, prevPages, { minImpressions: 50 }),
      striking: strikingDistance(queries),
      totals: { queries: queries.length, pages: pages.length },
    };
  } catch (error) {
    if (error instanceof GscNotConnectedError) {
      return { connected: false as const };
    }
    throw error;
  }
}

export const DashboardTrendsService = { get };
