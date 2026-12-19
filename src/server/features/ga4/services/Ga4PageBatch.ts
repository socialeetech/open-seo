import { createGa4DataClient } from "@/server/lib/ga4Client";
import { Ga4ReportError } from "@/server/lib/ga4Errors";
import { Ga4ConnectionRepository } from "@/server/features/ga4/repositories/Ga4ConnectionRepository";
import { shiftGa4Date } from "./Ga4Dates";
import { normalizeGa4Response } from "./Ga4ReportNormalization";
import { mapGa4ReportError, resolveGa4DateRange } from "./Ga4ReportingService";

// A handful of small reports about one page, run side by side. Each one stands
// alone: if Analytics refuses one (a property without that field, say) the
// others still come back.

export type Ga4Row = Record<string, string | number | null>;

export type PageReportSpec = {
  dimensions: string[];
  metrics: string[];
  dimensionFilter?: unknown;
  metricFilter?: unknown;
  orderMetric?: string;
  limit?: number;
};

export type PageReportResult =
  | { ok: true; rows: Ga4Row[] }
  | { ok: false; message: string };

/** `period` is a number of days ending today (in the property's time zone),
 *  or an explicit start and end day. */
export async function runPageReports(
  projectId: string,
  period: number | { start: string; end: string },
  specs: PageReportSpec[],
): Promise<{
  range: { start: string; end: string };
  results: PageReportResult[];
}> {
  const connection = await Ga4ConnectionRepository.getByProjectId(projectId);
  if (!connection) {
    throw new Ga4ReportError(
      "ga4_not_connected",
      "Google Analytics is not connected for this project.",
    );
  }
  const resolved = resolveGa4DateRange({}, connection.propertyTimeZone);
  const end =
    typeof period === "number"
      ? resolved.resolvedDateRange.endDate
      : period.end;
  const start =
    typeof period === "number"
      ? shiftGa4Date(end, -(period - 1))
      : period.start;
  const client = createGa4DataClient({
    userId: connection.connectedByUserId,
    ga4AccountId: connection.ga4AccountId,
    propertyId: connection.propertyId,
  });
  const results = await Promise.all(
    specs.map(async (spec): Promise<PageReportResult> => {
      const request = {
        dateRanges: [{ startDate: start, endDate: end }],
        dimensions: spec.dimensions.map((name) => ({ name })),
        metrics: spec.metrics.map((name) => ({ name })),
        dimensionFilter: spec.dimensionFilter,
        metricFilter: spec.metricFilter,
        offset: "0",
        limit: String(spec.limit ?? 100),
        orderBys: [
          spec.orderMetric
            ? { metric: { metricName: spec.orderMetric }, desc: true }
            : { dimension: { dimensionName: spec.dimensions[0] ?? "date" } },
        ],
        keepEmptyRows: false as const,
        returnPropertyQuota: true as const,
      };
      try {
        const response = await client.runReport(request);
        return { ok: true, rows: normalizeGa4Response(response, request).rows };
      } catch (error) {
        try {
          mapGa4ReportError(error);
        } catch (mapped) {
          return {
            ok: false,
            message:
              mapped instanceof Error ? mapped.message : "Report failed.",
          };
        }
        return { ok: false, message: "Report failed." };
      }
    }),
  );
  return { range: { start, end }, results };
}
