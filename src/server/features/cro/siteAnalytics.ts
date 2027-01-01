import type { Goals } from "@/server/features/cro/goals";
import { COMMERCE } from "@/server/features/cro/goals";
import {
  CRO_DAYS,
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
import type {
  Ga4Row,
  PageReportSpec,
} from "@/server/features/ga4/services/Ga4PageBatch";
import { allOf } from "@/server/features/ga4/services/Ga4PageFilters";
import { sumBy } from "@/shared/cro/stats";
import type { Cell, FunnelStep, SiteFacts } from "@/shared/cro/types";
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

/** Everything the site-wide diagnosis needs from Analytics. */
export async function readSiteAnalytics(
  projectId: string,
  domain: string,
  goals: Goals,
) {
  const site = onSite(domain);
  // An impossible event keeps the reports aligned when nothing counts yet.
  const wins = goals.goals.length > 0 ? goals.goals : ["(none)"];
  const commerce = goals.siteType === "ecommerce";
  const stepEvents = commerce
    ? COMMERCE.map(([event]) => event)
    : ["user_engagement", "form_start"];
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
    cells: ["landingPage", "sessionDefaultChannelGroup"],
    browsers: ["browser", "deviceCategory"],
    queries: ["sessionGoogleAdsQuery", "landingPage"],
    campaigns: ["sessionCampaignName", "landingPage"],
  };
  const specs: PageReportSpec[] = [
    visits,
    funnel(stepEvents),
    won,
    ...pair({ dimensions: split.cells, limit: 500 }, site, wins),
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
    start: addDays(goals.range.start, -CRO_DAYS),
    end: addDays(goals.range.start, -1),
  };
  const now = await reports(projectId, goals.range, specs, 5);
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
    cells: joined(cellRows, cellWins, split.cells).flatMap(
      ({ row, ...counts }): Cell[] =>
        NO_VALUE.has(str(row.landingPage))
          ? []
          : [
              {
                ...counts,
                page: str(row.landingPage),
                source: str(row.sessionDefaultChannelGroup),
              },
            ],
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
  } satisfies Partial<SiteFacts>;
}
