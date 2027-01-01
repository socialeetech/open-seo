import type { Goals } from "@/server/features/cro/goals";
import {
  FREE_CAMPAIGNS,
  inList,
  joined,
  NO_VALUE,
  not,
  num,
  onSite,
  paid,
  pair,
  reports,
  str,
} from "@/server/features/cro/analyticsReports";
import { allOf } from "@/server/features/ga4/services/Ga4PageFilters";
import type { Cell, Counts, PaidRow } from "@/shared/cro/types";

export type PageAnalytics = {
  /** This page's visits by source, next to the whole site's. */
  cells: Cell[];
  devices: Array<Counts & { name: string }>;
  queries: PaidRow[];
  campaigns: PaidRow[];
  form: { starts: number; submits: number };
  items: Array<{
    event: string;
    item: string;
    sessions: number;
    value: number;
  }>;
};

/** Stands for every other page when one page is judged. */
const REST = "(rest of the site)";

export async function readPageAnalytics(input: {
  projectId: string;
  domain: string;
  path: string;
  goals: Goals;
  /** The script's event names and its custom dimension. */
  script: { events: string[]; dimension: string };
}): Promise<PageAnalytics> {
  const { projectId, domain, path, goals, script } = input;
  const site = onSite(domain);
  const wins = goals.goals.length > 0 ? goals.goals : ["(none)"];
  const bare = path.length > 1 ? path.replace(/\/+$/, "") : path;
  const paths = [...new Set([path, bare, `${bare}/`])];
  const landed = inList("landingPage", paths);
  const onPage = inList("pagePath", paths);
  const source = ["sessionDefaultChannelGroup"];
  const { rows } = await reports(
    projectId,
    goals.range,
    [
      ...pair(
        { dimensions: source, limit: 30, dimensionFilter: landed },
        site,
        wins,
      ),
      ...pair({ dimensions: source, limit: 30 }, site, wins),
      ...pair(
        { dimensions: ["deviceCategory"], dimensionFilter: landed },
        site,
        wins,
      ),
      ...pair(
        {
          dimensions: ["sessionGoogleAdsQuery"],
          limit: 50,
          dimensionFilter: landed,
        },
        site,
        wins,
      ),
      ...pair(
        {
          dimensions: ["sessionCampaignName"],
          limit: 30,
          dimensionFilter: allOf(
            landed,
            not(inList("sessionCampaignName", FREE_CAMPAIGNS)),
          ),
        },
        site,
        wins,
      ),
      {
        dimensions: ["eventName"],
        metrics: ["sessions"],
        dimensionFilter: allOf(
          site,
          onPage,
          inList("eventName", ["form_start", "form_submit"]),
        ),
      },
      {
        dimensions: ["eventName", script.dimension],
        metrics: ["sessions", "eventValue"],
        dimensionFilter: allOf(
          site,
          onPage,
          inList("eventName", script.events),
        ),
        orderMetric: "sessions",
        limit: 250,
      },
    ],
    4,
  );
  const cellsOf = (at: number, page: string): Cell[] =>
    joined(rows[at], rows[at + 1], source).map(({ row, ...counts }) => ({
      ...counts,
      page,
      source: str(row.sessionDefaultChannelGroup),
    }));
  const here = cellsOf(0, path);
  const rest = cellsOf(2, REST).map((all) => {
    const own = here.find((c) => c.source === all.source);
    return {
      ...all,
      sessions: Math.max(0, all.sessions - (own?.sessions ?? 0)),
      conversions: Math.max(0, all.conversions - (own?.conversions ?? 0)),
    };
  });
  const forms = new Map(
    (rows[10] ?? []).map((r) => [str(r.eventName), num(r.sessions)]),
  );
  const named = (at: number, field: string): PaidRow[] =>
    paid(
      joined(rows[at], rows[at + 1], [field]).map((r) => ({
        ...r,
        row: { ...r.row, landingPage: path },
      })),
      field,
    );
  return {
    cells: [...here, ...rest],
    devices: joined(rows[4], rows[5], ["deviceCategory"]).map(
      ({ row, sessions, conversions }) => ({
        name: str(row.deviceCategory),
        sessions,
        conversions,
      }),
    ),
    queries: named(6, "sessionGoogleAdsQuery"),
    campaigns: named(8, "sessionCampaignName"),
    form: {
      starts: forms.get("form_start") ?? 0,
      submits: forms.get("form_submit") ?? 0,
    },
    items: (rows[11] ?? []).flatMap((r) =>
      NO_VALUE.has(str(r[script.dimension]))
        ? []
        : [
            {
              event: str(r.eventName),
              item: str(r[script.dimension]),
              sessions: num(r.sessions),
              value: num(r.eventValue),
            },
          ],
    ),
  };
}
