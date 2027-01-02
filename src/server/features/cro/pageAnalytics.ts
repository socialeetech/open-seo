import { COMMERCE, type Goals } from "@/server/features/cro/goals";
import {
  FREE_CAMPAIGNS,
  inList,
  joined,
  NO_VALUE,
  not,
  num,
  paid,
  pair,
  reports,
  str,
  type Range,
} from "@/server/features/cro/analyticsReports";
import { mergeCells } from "@/server/features/cro/siteAnalytics";
import type { Ga4Row } from "@/server/features/ga4/services/Ga4PageBatch";
import { allOf } from "@/server/features/ga4/services/Ga4PageFilters";
import { sourceName } from "@/shared/cro/sources";
import { sumBy } from "@/shared/cro/stats";
import type { Cell, Counts, FunnelStep, PaidRow } from "@/shared/cro/types";

/** How far visits that start here get, next to all visits. */
export type PageStep = {
  event: string;
  label: string;
  here: number;
  site: number;
};

export type PageAnalytics = {
  /** This page's visits by source, next to the whole site's. */
  cells: Cell[];
  steps: PageStep[];
  /** Where people go from here, most followed first. */
  next: Array<{ page: string; views: number }>;
  views: number;
  devices: Array<Counts & { name: string; engaged: number }>;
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

/** The site's funnel, as the unit picker reads it. */
export const asFunnel = (steps: PageStep[]): FunnelStep[] =>
  steps.map(({ event, label, site }) => ({
    event,
    label,
    total: site,
    mobile: 0,
    desktop: 0,
    previous: 0,
  }));

/** Stands for every other page when one page is judged. */
const REST = "(rest of the site)";

export async function readPageAnalytics(input: {
  projectId: string;
  path: string;
  range: Range;
  site: unknown;
  goals: Goals;
  /** The script's event names and its custom dimension. */
  script: { events: string[]; dimension: string };
}): Promise<PageAnalytics> {
  const { projectId, path, range, site, goals, script } = input;
  const wins = goals.goals.length > 0 ? goals.goals : ["(none)"];
  const store = goals.siteType === "ecommerce";
  const middle: Array<[string, string]> = store
    ? COMMERCE.slice(0, -1)
    : [
        ["user_engagement", "Stayed to read"],
        ["form_start", "Started a form"],
      ];
  const bare = path.length > 1 ? path.replace(/\/+$/, "") : path;
  const paths = [...new Set([path, bare, `${bare}/`])];
  const landed = inList("landingPage", paths);
  const onPage = inList("pagePath", paths);
  const source = ["sessionSourceMedium"];
  const events = (where: unknown[], names: string[], dimensions: string[]) => ({
    dimensions: ["eventName", ...dimensions],
    metrics: ["sessions"],
    dimensionFilter: allOf(site, ...where, inList("eventName", names)),
    orderMetric: "sessions",
    limit: 300,
  });
  const names = middle.map(([event]) => event);
  const { rows } = await reports(
    projectId,
    range,
    [
      ...pair(
        { dimensions: source, limit: 100, dimensionFilter: landed },
        site,
        wins,
      ),
      ...pair({ dimensions: source, limit: 100 }, site, wins),
      events([landed], names, source),
      events([], names, source),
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
      events([onPage], ["form_start", "form_submit"], []),
      {
        dimensions: ["pagePath"],
        metrics: ["screenPageViews"],
        dimensionFilter: allOf(
          site,
          {
            filter: {
              fieldName: "pageReferrer",
              stringFilter: {
                matchType: "FULL_REGEXP",
                value: `https?://[^/]+${bare.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/?([?#].*)?`,
              },
            },
          },
          not(onPage),
        ),
        orderMetric: "screenPageViews",
        limit: 8,
      },
      {
        dimensions: ["pagePath"],
        metrics: ["screenPageViews"],
        dimensionFilter: allOf(site, onPage),
        orderMetric: "screenPageViews",
        limit: 5,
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
    6,
  );
  const stepsOf = (at: number, event: string) =>
    (rows[at] ?? []).filter((r) => str(r.eventName) === event);
  const micro = (at: number) =>
    new Map(
      stepsOf(at, store ? "add_to_cart" : "form_start").map((r) => [
        str(r.sessionSourceMedium),
        num(r.sessions),
      ]),
    );
  const cellsOf = (at: number, microAt: number, page: string): Cell[] => {
    const carts = micro(microAt);
    return mergeCells(
      joined(rows[at], rows[at + 1], source).map(({ row, ...counts }) => ({
        ...counts,
        micro: carts.get(str(row.sessionSourceMedium)) ?? 0,
        page,
        source: sourceName(str(row.sessionSourceMedium)),
      })),
    );
  };
  const here = cellsOf(0, 4, path);
  const everywhere = cellsOf(2, 5, REST);
  const rest = everywhere.map((all) => {
    const own = here.find((c) => c.source === all.source);
    const left = (key: "sessions" | "engaged" | "conversions" | "micro") =>
      Math.max(0, all[key] - (own?.[key] ?? 0));
    return {
      ...all,
      sessions: left("sessions"),
      engaged: left("engaged"),
      conversions: left("conversions"),
      micro: left("micro"),
    };
  });
  const total = (list: Ga4Row[]) => sumBy(list, (r) => num(r.sessions));
  const forms = new Map(
    (rows[12] ?? []).map((r) => [str(r.eventName), num(r.sessions)]),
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
    steps: [
      {
        event: "visit",
        label: "Landed here",
        here: sumBy(here, (c) => c.sessions),
        site: sumBy(everywhere, (c) => c.sessions),
      },
      ...middle
        .map(([event, label]) => ({
          event,
          label,
          here: total(stepsOf(4, event)),
          site: total(stepsOf(5, event)),
        }))
        .filter((s) => s.site > 0),
      {
        event: store ? "purchase" : "goal",
        label: store ? "Bought" : "Got in touch",
        here: sumBy(here, (c) => c.conversions),
        site: sumBy(everywhere, (c) => c.conversions),
      },
    ],
    next: (rows[13] ?? []).map((r) => ({
      page: str(r.pagePath),
      views: num(r.screenPageViews),
    })),
    views: sumBy(rows[14] ?? [], (r) => num(r.screenPageViews)),
    devices: joined(rows[6], rows[7], ["deviceCategory"]).map(
      ({ row, ...counts }) => ({ ...counts, name: str(row.deviceCategory) }),
    ),
    queries: named(8, "sessionGoogleAdsQuery"),
    campaigns: named(10, "sessionCampaignName"),
    form: {
      starts: forms.get("form_start") ?? 0,
      submits: forms.get("form_submit") ?? 0,
    },
    items: (rows[15] ?? []).flatMap((r) =>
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
