import type { ExperimentMetric } from "@/types/schemas/seoLab";

// Pure maths for an experiment readout. It never decides whether the test
// "won": the decision rule was written by a person before the change shipped,
// so the tool lays out test vs control numbers and the person applies it.

type PageRow = {
  keys?: string[];
  clicks: number;
  impressions: number;
  position?: number;
};

export type GroupTotals = {
  pages: number;
  clicks: number;
  impressions: number;
  // Impression-weighted, like Search Console's own average. null = no data.
  position: number | null;
};

export type GroupChange = {
  pre: GroupTotals;
  post: GroupTotals;
  // Percent change for clicks and impressions, null when the before value is 0.
  clicksPct: number | null;
  impressionsPct: number | null;
  // After minus before. Negative is a better (higher) ranking.
  positionDelta: number | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;

export function shiftDay(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS,
  );
}

/** Same page for people and for Search Console: host without www, no query,
 *  no hash, no trailing slash. Campaign-tagged copies of a page fold into it. */
export function normalizePageUrl(raw: string): string {
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    const path = url.pathname.replace(/\/+$/, "") || "/";
    return `${host}${path}`;
  } catch {
    return raw.trim().toLowerCase();
  }
}

export function totalsForUrls(rows: PageRow[], urls: string[]): GroupTotals {
  const wanted = new Set(urls.map(normalizePageUrl));
  const seen = new Set<string>();
  let clicks = 0;
  let impressions = 0;
  let positionWeight = 0;
  for (const row of rows) {
    const page = row.keys?.[0];
    if (!page) continue;
    const key = normalizePageUrl(page);
    if (!wanted.has(key)) continue;
    seen.add(key);
    clicks += row.clicks;
    impressions += row.impressions;
    positionWeight += (row.position ?? 0) * row.impressions;
  }
  return {
    pages: seen.size,
    clicks,
    impressions,
    position: impressions > 0 ? positionWeight / impressions : null,
  };
}

function pct(before: number, after: number): number | null {
  return before > 0 ? ((after - before) / before) * 100 : null;
}

export function groupChange(pre: GroupTotals, post: GroupTotals): GroupChange {
  return {
    pre,
    post,
    clicksPct: pct(pre.clicks, post.clicks),
    impressionsPct: pct(pre.impressions, post.impressions),
    positionDelta:
      pre.position !== null && post.position !== null
        ? post.position - pre.position
        : null,
  };
}

/** Test minus control for the experiment's metric. Percent points for clicks
 *  and impressions, positions for position. null when either side is empty. */
export function testMinusControl(
  metric: ExperimentMetric,
  test: GroupChange,
  control: GroupChange | null,
): number | null {
  if (!control) return null;
  const pick = (g: GroupChange) =>
    metric === "clicks"
      ? g.clicksPct
      : metric === "impressions"
        ? g.impressionsPct
        : g.positionDelta;
  const t = pick(test);
  const c = pick(control);
  return t === null || c === null ? null : t - c;
}

/** The after window runs from the start date for the planned number of days,
 *  cut off at the last day Search Console has final data for. The before
 *  window is the same length ending the day before the start. */
export function resolveWindows(input: {
  startDate: string;
  windowDays: number;
  lastDataDay: string;
}) {
  const plannedEnd = shiftDay(input.startDate, input.windowDays - 1);
  const postEnd =
    plannedEnd <= input.lastDataDay ? plannedEnd : input.lastDataDay;
  const postDays = daysBetween(input.startDate, postEnd) + 1;
  if (postDays < 1) return null;
  return {
    complete: plannedEnd <= input.lastDataDay,
    postDays,
    post: { startDate: input.startDate, endDate: postEnd },
    pre: {
      startDate: shiftDay(input.startDate, -postDays),
      endDate: shiftDay(input.startDate, -1),
    },
  };
}
