// Numbers behind the month-on-month card and the targets. Everything here is
// plain data in, plain data out, so it can be tested without a connection.

export const METRICS = [
  "organic_clicks",
  "organic_visitors",
  "website_visits",
  "ai_visits",
] as const;
export type Metric = (typeof METRICS)[number];

export const METRIC_LABEL: Record<Metric, string> = {
  organic_clicks: "Organic clicks (Search Console)",
  organic_visitors: "Organic visitors (Analytics)",
  website_visits: "Website visits (all sources)",
  ai_visits: "AI visits (from AI assistants)",
};

export const METRIC_SHORT: Record<Metric, string> = {
  organic_clicks: "Organic clicks",
  organic_visitors: "Organic visitors",
  website_visits: "Website visits",
  ai_visits: "AI visits",
};

export type DayPoint = { date: string; value: number };
export type Series = Record<Metric, DayPoint[] | null>;

const DAY = 86_400_000;

const dayMs = (date: string) => Date.parse(`${date}T00:00:00.000Z`);
const isoOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function daysBetween(from: string, to: string): number {
  return Math.round((dayMs(to) - dayMs(from)) / DAY);
}

export function addDays(date: string, days: number): string {
  return isoOf(dayMs(date) + days * DAY);
}

/** GA4 sends dates as 20261218. */
export function normaliseDate(raw: string): string {
  return /^\d{8}$/.test(raw)
    ? `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`
    : raw;
}

export type Month = {
  /** First day of the month, YYYY-MM-01. */
  month: string;
  value: number;
  /** Days with data in the month so far. */
  days: number;
  /** Days in the calendar month. */
  length: number;
  partial: boolean;
  /** What the month is heading for at its current daily rate. */
  pace: number | null;
};

function monthLength(month: string): number {
  const d = new Date(`${month}T00:00:00.000Z`);
  return new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
  ).getUTCDate();
}

/** The last `count` calendar months ending with the one `today` falls in. */
export function monthlyTotals(
  points: DayPoint[],
  today: string,
  count = 4,
): Month[] {
  const current = `${today.slice(0, 7)}-01`;
  const months: string[] = [];
  const cursor = new Date(`${current}T00:00:00.000Z`);
  for (let i = 0; i < count; i++) {
    months.unshift(isoOf(cursor.getTime()));
    cursor.setUTCMonth(cursor.getUTCMonth() - 1);
  }
  const lastData = points.reduce((a, p) => (p.date > a ? p.date : a), "");
  return months.map((month) => {
    const prefix = month.slice(0, 7);
    const inMonth = points.filter((p) => p.date.startsWith(prefix));
    const value = inMonth.reduce((a, p) => a + p.value, 0);
    const length = monthLength(month);
    const partial = month === current && lastData < addDays(month, length - 1);
    const elapsed = partial
      ? Math.max(1, daysBetween(month, lastData) + 1)
      : length;
    return {
      month,
      value,
      days: inMonth.length,
      length,
      partial,
      pace:
        partial && inMonth.length > 0
          ? Math.round((value / elapsed) * length)
          : null,
    };
  });
}

/** Percent change from `before` to `after`, or null when there's no base. */
export function changePct(before: number, after: number): number | null {
  if (before <= 0) return null;
  return Math.round(((after - before) / before) * 1000) / 10;
}

/** Total for the `days` days ending on `end` (inclusive). */
export function windowTotal(
  points: DayPoint[],
  end: string,
  days: number,
): number {
  const start = addDays(end, -(days - 1));
  return points.reduce(
    (a, p) => (p.date >= start && p.date <= end ? a + p.value : a),
    0,
  );
}

/** The newest day we have numbers for. */
export function lastDay(points: DayPoint[]): string | null {
  const last = points.reduce((a, p) => (p.date > a ? p.date : a), "");
  return last || null;
}

export const TARGET_WINDOW = 30;

export type TargetInput = {
  metric: Metric;
  target: number;
  /** Where the 30-day figure stood when the target was set. */
  startValue: number | null;
  /** Day the target was set. */
  createdOn: string;
  dueDate: string | null;
};

export type TargetProgress = {
  current: number | null;
  /** 0 to 100, share of the way from start to target. */
  percent: number;
  left: number;
  reached: boolean;
  daysLeft: number | null;
  /** Where the 30-day figure should be today to reach the target on time. */
  expectedNow: number | null;
  status: "reached" | "on_track" | "behind" | "no_data" | "open";
};

export function progressOf(
  input: TargetInput,
  points: DayPoint[] | null,
  today: string,
): TargetProgress {
  const end = points ? lastDay(points) : null;
  if (!points || !end) {
    return {
      current: null,
      percent: 0,
      left: input.target,
      reached: false,
      daysLeft: input.dueDate ? daysBetween(today, input.dueDate) : null,
      expectedNow: null,
      status: "no_data",
    };
  }
  const current = windowTotal(points, end, TARGET_WINDOW);
  const start = input.startValue ?? 0;
  const span = Math.max(1, input.target - start);
  const percent = Math.max(
    0,
    Math.min(100, Math.round(((current - start) / span) * 100)),
  );
  const reached = current >= input.target;
  const daysLeft = input.dueDate ? daysBetween(today, input.dueDate) : null;
  let expectedNow: number | null = null;
  if (input.dueDate) {
    const total = Math.max(1, daysBetween(input.createdOn, input.dueDate));
    const gone = Math.min(
      total,
      Math.max(0, daysBetween(input.createdOn, today)),
    );
    expectedNow = Math.round(start + (input.target - start) * (gone / total));
  }
  const status = reached
    ? "reached"
    : expectedNow === null
      ? "open"
      : current >= expectedNow
        ? "on_track"
        : "behind";
  return {
    current,
    percent,
    left: Math.max(0, input.target - current),
    reached,
    daysLeft,
    expectedNow,
    status,
  };
}
