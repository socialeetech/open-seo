import type { Goals } from "@/server/features/cro/goals";
import { COMMERCE } from "@/server/features/cro/goals";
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
import type {
  Ga4Row,
  PageReportSpec,
} from "@/server/features/ga4/services/Ga4PageBatch";
import { allOf } from "@/server/features/ga4/services/Ga4PageFilters";
import { sumBy } from "@/shared/cro/stats";
import { isMislabelledAd, sourceName } from "@/shared/cro/sources";
import type {
  Cell,
  FunnelStep,
  SiteFacts,
  SourceFunnel,
} from "@/shared/cro/types";
import { addDays } from "@/shared/experiments/windows";

const byDevice = (rows: Ga4Row[]) => ({
  total: sumBy(rows, (r) => num(r.sessions)),
  mobile: sumBy(
    rows.filter((r) => str(r.deviceCategory) === "mobile"),
    (r) => num(r.sessions),
  ),
  desktop: sumBy(
    rows.filter((r) => str(r.deviceCategory) === "desktop"),
    (r) => num(r.sessions),
  ),
});

const daysIn = ({ start, end }: Range) =>
  Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1;

/** One row per page and source name, whatever utm values it came under. */
export function mergeCells(cells: Cell[]): Cell[] {
  const merged = new Map<string, Cell>();
  for (const c of cells) {
    const key = `${c.page}\n${c.source}`;
    const m = merged.get(key);
    if (!m) merged.set(key, { ...c });
    else {
      m.sessions += c.sessions;
      m.engaged += c.engaged;
      m.conversions += c.conversions;
      m.micro += c.micro;
    }
  }
  return [...merged.values()];
}

/** Everything the site-wide diagnosis needs from Analytics. */
export async function readSiteAnalytics(
  projectId: string,
  range: Range,
  site: unknown,
  goals: Goals,
) {
  // An impossible event keeps the reports aligned when nothing counts yet.
  const wins = goals.goals.length > 0 ? goals.goals : ["(none)"];
  const commerce = goals.siteType === "ecommerce";
  const stepEvents = commerce
    ? COMMERCE.map(([event]) => event)
    : ["user_engagement", "form_start"];
  const microEvent = commerce ? "add_to_cart" : "form_start";
  const funnel = (events: string[]): PageReportSpec => ({
    dimensions: ["eventName", "deviceCategory"],
    metrics: ["sessions"],
    dimensionFilter: allOf(site, inList("eventName", events)),
  });
  const visits: PageReportSpec = {
    dimensions: ["deviceCategory"],
    metrics: ["sessions"],
    dimensionFilter: site,
  };
  const won: PageReportSpec = {
    ...visits,
    dimensionFilter: allOf(site, inList("eventName", wins)),
  };
  const split = {
    cells: ["landingPage", "sessionSourceMedium"],
    sources: ["sessionSourceMedium"],
    visitors: ["newVsReturning"],
    browsers: ["browser", "deviceCategory"],
    queries: ["sessionGoogleAdsQuery", "landingPage"],
    campaigns: ["sessionCampaignName", "landingPage"],
  };
  const specs: PageReportSpec[] = [
    visits,
    funnel(stepEvents),
    won,
    ...pair({ dimensions: split.cells, limit: 1000 }, site, wins),
    {
      dimensions: split.cells,
      metrics: ["sessions"],
      dimensionFilter: allOf(site, inList("eventName", [microEvent])),
      orderMetric: "sessions",
      limit: 1000,
    },
    ...pair({ dimensions: split.sources, limit: 100 }, site, wins),
    {
      dimensions: ["eventName", "sessionSourceMedium"],
      metrics: ["sessions"],
      dimensionFilter: allOf(site, inList("eventName", stepEvents)),
      orderMetric: "sessions",
      limit: 400,
    },
    {
      dimensions: split.sources,
      metrics: ["purchaseRevenue"],
      dimensionFilter: site,
      orderMetric: "purchaseRevenue",
      limit: 100,
    },
    ...pair({ dimensions: split.visitors, limit: 5 }, site, wins),
    ...pair({ dimensions: split.browsers, limit: 30 }, site, wins),
    ...pair({ dimensions: split.queries, limit: 200 }, site, wins),
    ...pair(
      {
        dimensions: split.campaigns,
        limit: 200,
        dimensionFilter: not(inList("sessionCampaignName", FREE_CAMPAIGNS)),
      },
      site,
      wins,
    ),
    {
      dimensions: ["pagePath", "eventName"],
      metrics: ["sessions"],
      dimensionFilter: allOf(
        site,
        inList("eventName", ["form_start", "form_submit"]),
      ),
      orderMetric: "sessions",
      limit: 200,
    },
    {
      dimensions: ["searchTerm"],
      metrics: ["sessions"],
      dimensionFilter: allOf(
        site,
        inList("eventName", ["view_search_results"]),
      ),
      orderMetric: "sessions",
      limit: 20,
    },
    ...(commerce
      ? [
          {
            dimensions: ["itemName", "itemId"],
            metrics: ["itemsViewed", "itemsAddedToCart", "itemsPurchased"],
            orderMetric: "itemsViewed",
            limit: 200,
          },
        ]
      : []),
  ];
  const before = {
    start: addDays(range.start, -daysIn(range)),
    end: addDays(range.start, -1),
  };
  const now = await reports(projectId, range, specs, 6);
  const then = await reports(
    projectId,
    before,
    [visits, funnel(stepEvents), won],
    3,
  );
  const [
    visitRows = [],
    stepRows = [],
    wonRows = [],
    cellRows,
    cellWins,
    cellMicro = [],
    sourceRows,
    sourceWins,
    sourceSteps = [],
    revenueRows = [],
    visitorRows,
    visitorWins,
    browserRows,
    browserWins,
    queryRows,
    queryWins,
    campaignRows,
    campaignWins,
    formRows = [],
    searchRows = [],
    itemRows = [],
  ] = now.rows;
  const [oldVisits = [], oldSteps = [], oldWon = []] = then.rows;

  const step = (
    event: string,
    label: string,
    rows: Ga4Row[],
    old: Ga4Row[],
  ): FunnelStep => ({
    event,
    label,
    ...byDevice(rows),
    previous: byDevice(old).total,
  });
  const named = (event: string, rows: Ga4Row[]) =>
    rows.filter((r) => str(r.eventName) === event);
  const middle = (
    commerce
      ? COMMERCE.slice(0, -1)
      : ([
          ["user_engagement", "Stayed to read"],
          ["form_start", "Started a form"],
        ] as Array<[string, string]>)
  )
    .map(([event, label]) =>
      step(event, label, named(event, stepRows), named(event, oldSteps)),
    )
    // A step nobody reaches is one Analytics isn't told about.
    .filter((s) => s.total > 0);
  const steps = [
    step("visit", "Visited", visitRows, oldVisits),
    ...middle,
    step(
      commerce ? "purchase" : "goal",
      commerce ? "Bought" : "Got in touch",
      wonRows,
      oldWon,
    ),
  ];

  const cellKey = (r: Ga4Row) => split.cells.map((d) => str(r[d])).join("\n");
  const micro = new Map(cellMicro.map((r) => [cellKey(r), num(r.sessions)]));
  const stepNames = middle.map((s) => s.event);
  const funnels = new Map<string, SourceFunnel>();
  const sourceOf = (r: Ga4Row) => {
    const source = sourceName(str(r.sessionSourceMedium));
    const found = funnels.get(source) ?? {
      source,
      sessions: 0,
      engaged: 0,
      steps: steps.slice(1).map(() => 0),
      revenue: 0,
    };
    funnels.set(source, found);
    return found;
  };
  for (const r of joined(sourceRows, sourceWins, split.sources)) {
    const f = sourceOf(r.row);
    f.sessions += r.sessions;
    f.engaged += r.engaged;
    f.steps[f.steps.length - 1] = (f.steps.at(-1) ?? 0) + r.conversions;
  }
  for (const r of sourceSteps) {
    const at = stepNames.indexOf(str(r.eventName));
    const f = sourceOf(r);
    if (at >= 0) f.steps[at] = (f.steps[at] ?? 0) + num(r.sessions);
  }
  for (const r of revenueRows) sourceOf(r).revenue += num(r.purchaseRevenue);

  const forms = new Map<string, { starts: number; submits: number }>();
  for (const r of formRows) {
    const page = str(r.pagePath);
    const form = forms.get(page) ?? { starts: 0, submits: 0 };
    if (str(r.eventName) === "form_start") form.starts += num(r.sessions);
    else form.submits += num(r.sessions);
    forms.set(page, form);
  }

  return {
    steps,
    cells: mergeCells(
      joined(cellRows, cellWins, split.cells).flatMap(
        ({ row, ...counts }): Cell[] =>
          NO_VALUE.has(str(row.landingPage))
            ? []
            : [
                {
                  ...counts,
                  micro: micro.get(cellKey(row)) ?? 0,
                  page: str(row.landingPage),
                  source: sourceName(str(row.sessionSourceMedium)),
                },
              ],
      ),
    ),
    sourceFunnels: [...funnels.values()],
    mislabelledAds: joined(sourceRows, undefined, split.sources).flatMap(
      ({ row, sessions }) =>
        isMislabelledAd(str(row.sessionSourceMedium))
          ? [{ name: str(row.sessionSourceMedium), sessions }]
          : [],
    ),
    visitors: joined(visitorRows, visitorWins, split.visitors).flatMap(
      ({ row, ...counts }) =>
        NO_VALUE.has(str(row.newVsReturning))
          ? []
          : [{ ...counts, name: str(row.newVsReturning) }],
    ),
    browsers: joined(browserRows, browserWins, split.browsers).map(
      ({ row, sessions, conversions }) => ({
        browser: str(row.browser),
        device: str(row.deviceCategory),
        sessions,
        conversions,
      }),
    ),
    adQueries: paid(
      joined(queryRows, queryWins, split.queries),
      "sessionGoogleAdsQuery",
    ),
    campaigns: paid(
      joined(campaignRows, campaignWins, split.campaigns),
      "sessionCampaignName",
    ),
    forms: [...forms].map(([page, form]) => ({ page, ...form })),
    searches: searchRows.flatMap((r) =>
      NO_VALUE.has(str(r.searchTerm))
        ? []
        : [{ term: str(r.searchTerm), count: num(r.sessions) }],
    ),
    products: itemRows.map((r) => ({
      name: str(r.itemName),
      id: str(r.itemId),
      views: num(r.itemsViewed),
      carts: num(r.itemsAddedToCart),
      purchases: num(r.itemsPurchased),
      price: null,
      marketPrice: null,
      currency: null,
    })),
  } satisfies Partial<SiteFacts> & { visitors: unknown };
}
