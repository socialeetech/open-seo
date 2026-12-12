import { Ga4ReportingService } from "@/server/features/ga4/services/Ga4ReportingService";
import { shiftGa4Date } from "@/server/features/ga4/services/Ga4Dates";
import {
  classifyKeyEventActivity,
  describeKeyEventStatus,
  type KeyEventWindow,
} from "./keyEventActivity";

function sumWindow(rows: Array<Record<string, string | number | null>>) {
  const total: KeyEventWindow = { sessions: 0, keyEvents: 0 };
  for (const row of rows) {
    total.sessions += Number(row.sessions ?? 0);
    total.keyEvents += Number(row.keyEvents ?? 0);
  }
  return total;
}

/** Compares the last 28 complete GA4 days with the 28 before, across all
 *  channels. Read-only: one GA4 report per window. */
async function getKeyEventActivity(projectId: string) {
  const current = await Ga4ReportingService.runReport({
    projectId,
    kind: "traffic_acquisition",
    channel: "all",
    limit: 1000,
  });
  const { startDate } = current.request.resolvedDateRange;
  const previousRange = {
    startDate: shiftGa4Date(startDate, -28),
    endDate: shiftGa4Date(startDate, -1),
  };
  const previous = await Ga4ReportingService.runReport({
    projectId,
    kind: "traffic_acquisition",
    channel: "all",
    limit: 1000,
    ...previousRange,
  });
  const currentTotals = sumWindow(current.rows);
  const previousTotals = sumWindow(previous.rows);
  const status = classifyKeyEventActivity(currentTotals, previousTotals);
  return {
    status,
    message: describeKeyEventStatus(status),
    current: {
      ...currentTotals,
      ...current.request.resolvedDateRange,
    },
    previous: { ...previousTotals, ...previousRange },
  };
}

export const Ga4KeyEventActivityService = { getKeyEventActivity };
