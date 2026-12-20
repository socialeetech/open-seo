import { monthlyTotals, type DayPoint } from "@/shared/growth/growth";

// Month-by-month rows for the dashboard. Every number the tool can read gets
// the same four months, the same "month in progress is judged on its pace"
// rule, and the same good or bad reading, so the table reads one way.

export type MonthCell = {
  /** First day of the month, YYYY-MM-01. */
  month: string;
  value: number;
  partial: boolean;
  pace: number | null;
  /** Days of data behind the figure. */
  days: number;
};

export type RowUnit = "count" | "position";

export type MonthlyRow = {
  id: string;
  label: string;
  /** Which part of the dashboard owns it: search, site, local, channels. */
  group: "search" | "site" | "ai" | "local" | "channels";
  source: string;
  /** Rows of one family add up into a single consolidated row. */
  family: string;
  /** What the row belongs to inside its group, e.g. a Search Console property. */
  scope?: string;
  unit: RowUnit;
  lowerIsBetter: boolean;
  months: MonthCell[];
};

export function countRow(
  meta: Pick<
    MonthlyRow,
    "id" | "label" | "group" | "source" | "scope" | "family"
  >,
  points: DayPoint[] | null,
  today: string,
  count = 4,
): MonthlyRow | null {
  if (!points) return null;
  const months = monthlyTotals(points, today, count).map(
    (m): MonthCell => ({
      month: m.month,
      value: m.value,
      partial: m.partial,
      pace: m.pace,
      days: m.days,
    }),
  );
  return { ...meta, unit: "count", lowerIsBetter: false, months };
}

export type PositionDay = {
  date: string;
  impressions: number;
  position: number;
};

/** Average position per month, weighted by impressions like Search Console. */
export function positionRow(
  meta: Pick<
    MonthlyRow,
    "id" | "label" | "group" | "source" | "scope" | "family"
  >,
  days: PositionDay[] | null,
  today: string,
  count = 4,
): MonthlyRow | null {
  if (!days) return null;
  const current = `${today.slice(0, 7)}-01`;
  const cursor = new Date(`${current}T00:00:00.000Z`);
  const months: string[] = [];
  for (let i = 0; i < count; i++) {
    months.unshift(cursor.toISOString().slice(0, 10));
    cursor.setUTCMonth(cursor.getUTCMonth() - 1);
  }
  const cells = months.map((month): MonthCell => {
    const inMonth = days.filter((d) => d.date.startsWith(month.slice(0, 7)));
    const impressions = inMonth.reduce((a, d) => a + d.impressions, 0);
    const weighted = inMonth.reduce(
      (a, d) => a + d.position * d.impressions,
      0,
    );
    return {
      month,
      value:
        impressions > 0 ? Math.round((weighted / impressions) * 10) / 10 : 0,
      partial: month === current,
      pace: null,
      days: inMonth.length,
    };
  });
  return {
    ...meta,
    unit: "position",
    lowerIsBetter: true,
    months: cells,
  };
}

export type Score = {
  /** The latest month's figure; on pace when the month is still running. */
  latest: number;
  previous: number | null;
  /** Percent change, or points of position; null when there's no base. */
  change: number | null;
  direction: "up" | "down" | "flat" | "none";
  /** True when the change helps the site (a lower position helps too). */
  good: boolean | null;
};

const figureOf = (cell: MonthCell) => cell.pace ?? cell.value;

export function scoreOf(row: MonthlyRow): Score {
  const last = row.months[row.months.length - 1];
  const before = row.months[row.months.length - 2];
  if (!last) {
    return {
      latest: 0,
      previous: null,
      change: null,
      direction: "none",
      good: null,
    };
  }
  const latest = figureOf(last);
  const previous = before && before.days > 0 ? before.value : null;
  if (previous === null || (row.unit === "count" && previous <= 0)) {
    return { latest, previous, change: null, direction: "none", good: null };
  }
  const change =
    row.unit === "position"
      ? Math.round((latest - previous) * 10) / 10
      : Math.round(((latest - previous) / previous) * 1000) / 10;
  const flatBand = row.unit === "position" ? 0.2 : 2;
  const direction =
    Math.abs(change) < flatBand ? "flat" : change > 0 ? "up" : "down";
  const good =
    direction === "flat"
      ? null
      : row.lowerIsBetter
        ? direction === "down"
        : direction === "up";
  return { latest, previous, change, direction, good };
}

/** Values for a tiny trend line, oldest first. */
export function sparkValues(row: MonthlyRow): number[] {
  return row.months.map(figureOf);
}
