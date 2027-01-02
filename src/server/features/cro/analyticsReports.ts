import { chunk } from "remeda";
import {
  runPageReports,
  type Ga4Row,
  type PageReportSpec,
} from "@/server/features/ga4/services/Ga4PageBatch";
import { allOf } from "@/server/features/ga4/services/Ga4PageFilters";
import { AppError } from "@/server/lib/errors";
import { pickAudience, type AudienceChoice } from "@/shared/cro/audience";
import type { PaidRow } from "@/shared/cro/types";

// Reads the funnel from Analytics. Everything is counted in visits that
// contain an event, so each step and every conversion rate share one unit.
// Each report stands alone: a property without Google Ads or ecommerce just
// leaves that part empty.

// Analytics allows ten reports at once per property; leave room for others.
const AT_ONCE = 6;

export type Range = { start: string; end: string };
export const num = (v: Ga4Row[string] | undefined) => Number(v ?? 0);
export const str = (v: Ga4Row[string] | undefined) => String(v ?? "");

export const inList = (fieldName: string, values: string[]) => ({
  filter: { fieldName, inListFilter: { values } },
});
export const not = (expression: unknown) => ({ notExpression: expression });
const onSite = (domain: string) =>
  inList("hostName", [domain, `www.${domain}`]);

/** How the person looking has narrowed the visits. */
export type CroView = {
  audience: AudienceChoice;
  /** A name from sources.ts, or null for every source. */
  source: string | null;
  days: 28 | 90;
};

/** Who visited, and the filter that keeps every other report to them. */
export async function readAudience(
  projectId: string,
  domain: string,
  view: CroView,
) {
  const site = onSite(domain);
  const { range, rows } = await reports(
    projectId,
    view.days,
    [
      {
        dimensions: ["country", "sessionSourceMedium"],
        metrics: ["sessions", "engagedSessions"],
        dimensionFilter: site,
        orderMetric: "sessions",
        limit: 2000,
      },
    ],
    1,
  );
  const audience = pickAudience(
    (rows[0] ?? []).map((r) => ({
      country: str(r.country),
      sourceMedium: str(r.sessionSourceMedium),
      sessions: num(r.sessions),
      engaged: num(r.engagedSessions),
    })),
    view.audience,
  );
  const source = audience.sources.find((s) => s.name === view.source);
  return {
    range,
    audience,
    site,
    filter: allOf(
      site,
      ...(audience.keep ? [inList("country", audience.keep)] : []),
      ...(view.audience !== "all" && audience.teamValues.length > 0
        ? [not(inList("sessionSourceMedium", audience.teamValues))]
        : []),
      ...(view.source
        ? [inList("sessionSourceMedium", source?.values ?? ["(none)"])]
        : []),
    ),
  };
}

/** `needed`: how many of the first reports nothing can be said without. A
 *  failed read must never look like "nobody converted". */
export async function reports(
  projectId: string,
  period: number | Range,
  specs: PageReportSpec[],
  needed: number,
) {
  const rows: Ga4Row[][] = [];
  let range = { start: "", end: "" };
  for (const part of chunk(specs, AT_ONCE)) {
    const answer = await runPageReports(projectId, period, part);
    range = answer.range;
    for (const r of answer.results) {
      if (!r.ok && rows.length < needed)
        throw new AppError("VALIDATION_ERROR", r.message);
      rows.push(r.ok ? r.rows : []);
    }
  }
  return { range, rows };
}

/** All visits and the converting ones, for the same split of the traffic. */
export function pair(
  split: Omit<PageReportSpec, "metrics">,
  site: unknown,
  goals: string[],
): PageReportSpec[] {
  const filter = split.dimensionFilter
    ? allOf(site, split.dimensionFilter)
    : site;
  return [
    {
      ...split,
      metrics: ["sessions", "engagedSessions"],
      dimensionFilter: filter,
      orderMetric: "sessions",
    },
    {
      ...split,
      metrics: ["sessions"],
      dimensionFilter: allOf(filter, inList("eventName", goals)),
      orderMetric: "sessions",
    },
  ];
}

/** Joins what `pair` read. */
export function joined(
  all: Ga4Row[] | undefined,
  converted: Ga4Row[] | undefined,
  dimensions: string[],
) {
  const key = (r: Ga4Row) => dimensions.map((d) => str(r[d])).join("\n");
  const wins = new Map((converted ?? []).map((r) => [key(r), num(r.sessions)]));
  return (all ?? []).map((row) => ({
    row,
    sessions: num(row.sessions),
    engaged: num(row.engagedSessions),
    conversions: wins.get(key(row)) ?? 0,
  }));
}

export const NO_VALUE = new Set(["", "(not set)", "(other)", "(not provided)"]);

export const paid = (
  rows: ReturnType<typeof joined>,
  field: string,
): PaidRow[] =>
  rows.flatMap(({ row, ...counts }) =>
    NO_VALUE.has(str(row[field])) || NO_VALUE.has(str(row.landingPage))
      ? []
      : [{ ...counts, name: str(row[field]), page: str(row.landingPage) }],
  );

export const FREE_CAMPAIGNS = [
  "(organic)",
  "(direct)",
  "(referral)",
  "(not set)",
  "",
];
