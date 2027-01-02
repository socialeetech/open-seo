import { sort } from "remeda";
import {
  inList,
  not,
  num,
  readAudience,
  reports,
  type CroView,
} from "@/server/features/cro/analyticsReports";
import { readGoals } from "@/server/features/cro/goals";
import {
  asFunnel,
  readPageAnalytics,
  type PageAnalytics,
} from "@/server/features/cro/pageAnalytics";
import { readSiteAnalytics } from "@/server/features/cro/siteAnalytics";
import { ClarityService } from "@/server/features/cro/ClarityService";
import { CroRepository } from "@/server/features/cro/CroRepository";
import { busiestPages, readOwnPage } from "@/server/features/cro/livePages";
import { withMarketPrices } from "@/server/features/cro/marketPrices";
import {
  addRivals,
  getRivals,
  pathOf,
  requireDomain,
  suggestRivals,
} from "@/server/features/cro/rivals";
import { allOf } from "@/server/features/ga4/services/Ga4PageFilters";
import { GscService } from "@/server/features/gsc/services/GscService";
import { PageSpeedRepository } from "@/server/features/pagespeed/repositories/PageSpeedRepository";
import { AppError, describeError } from "@/server/lib/errors";
import { Ga4ReportError } from "@/server/lib/ga4Errors";
import { compareOffers } from "@/shared/cro/offer";
import { matchQueries, pageCauses } from "@/shared/cro/pageCauses";
import { CRO_EVENTS, CRO_PARAM, readSections } from "@/shared/cro/sections";
import { siteCauses } from "@/shared/cro/siteCauses";
import {
  type Behaviour,
  type SiteFacts,
  type SiteType,
} from "@/shared/cro/types";
import { sumBy } from "@/shared/cro/stats";
import { judge, pageKind, pickUnit, regroup } from "@/shared/cro/unit";
import { pageKey } from "@/shared/page-key";

// Puts the facts together and hands them to the rules in @/shared/cro. Every
// source is free, and each may be missing: the answer says which were read.

const SPEED_RUNS = 300;

const pathOfKey = (key: string) => key.replace(/^[^/]+/, "") || "/";

/** A source that can be missing without stopping the rest. */
async function optional<T>(name: string, read: Promise<T>, fallback: T) {
  try {
    return await read;
  } catch (error) {
    console.warn(`[cro] ${name} not read:`, describeError(error));
    return fallback;
  }
}

/** Why Analytics couldn't be read, in words for the screen; else rethrows. */
function analyticsProblem(error: unknown) {
  if (error instanceof Ga4ReportError)
    return {
      connected: error.code !== "ga4_not_connected",
      message: error.message,
    };
  if (error instanceof AppError)
    return { connected: true, message: error.message };
  throw error;
}

async function speedByPath(projectId: string) {
  const runs = await PageSpeedRepository.listRuns(projectId, SPEED_RUNS);
  const byPath = new Map<string, number>();
  for (const run of runs) {
    const key = pageKey(run.url);
    // Newest first, so the first one per page is the one to keep.
    if (run.strategy === "mobile" && run.lcpMs !== null && key) {
      const path = pathOfKey(key);
      if (!byPath.has(path)) byPath.set(path, run.lcpMs);
    }
  }
  return byPath;
}

const byPath = (rows: Behaviour[]) =>
  rows.map((b) => ({ ...b, page: pathOfKey(b.page) }));

/** Checkouts started in the visits the audience leaves out. */
async function removedCheckouts(
  projectId: string,
  who: Awaited<ReturnType<typeof readAudience>>,
) {
  if (who.audience.choice !== "people" || !who.audience.keep) return 0;
  const { rows } = await reports(
    projectId,
    who.range,
    [
      {
        dimensions: ["eventName"],
        metrics: ["sessions"],
        dimensionFilter: allOf(
          who.site,
          not(inList("country", who.audience.keep)),
          inList("eventName", ["begin_checkout"]),
        ),
      },
    ],
    0,
  );
  return sumBy(rows[0] ?? [], (r) => num(r.sessions));
}

/** One visitor can move a small page; these aren't worth a row. */
const MIN_ROW_VISITS = 3;

async function getSite(projectId: string, view: CroView) {
  const [domain, settings] = await Promise.all([
    requireDomain(projectId),
    CroRepository.getSettings(projectId),
  ]);
  const [behaviour, speed] = await Promise.all([
    ClarityService.getBehaviour(projectId),
    speedByPath(projectId),
  ]);
  const setup = {
    domain,
    siteType: settings?.siteType ?? null,
    goalEvent: settings?.goalEvent ?? null,
    measurementId: settings?.measurementId ?? null,
    clarity: {
      connected: Boolean(settings?.clarityToken),
      pages: behaviour.length,
      error: settings?.clarityError ?? null,
    },
  };
  let read;
  try {
    const who = await readAudience(projectId, domain, view);
    const goals = await readGoals(projectId, who.range, who.filter, {
      siteType: setup.siteType,
      goalEvent: setup.goalEvent,
    });
    read = {
      who,
      goals,
      analytics: await readSiteAnalytics(
        projectId,
        who.range,
        who.filter,
        goals,
      ),
      checkouts: await removedCheckouts(projectId, who),
    };
  } catch (error) {
    return { ready: false as const, setup, problem: analyticsProblem(error) };
  }
  const { who, goals, checkouts } = read;
  const { visitors, ...analytics } = read.analytics;
  const visited = new Set(analytics.cells.map((c) => c.page));
  const unit = pickUnit(goals.siteType, analytics.steps);
  const products = await optional(
    "market prices",
    withMarketPrices(projectId, analytics.products),
    analytics.products,
  );
  const facts: SiteFacts = {
    ...analytics,
    siteType: goals.siteType,
    days: view.days,
    audience: who.audience,
    unit,
    removedCheckouts: checkouts,
    goals: goals.goals,
    emptyGoals: goals.emptyGoals,
    products,
    behaviour: byPath(behaviour),
    slowPages: sort(
      [...speed].flatMap(([page, lcpMs]) =>
        visited.has(page) || visited.has(`${page}/`) ? [{ page, lcpMs }] : [],
      ),
      (a, b) => b.lcpMs - a.lcpMs,
    ),
  };
  const won = facts.steps.at(-1)?.total ?? 0;
  return {
    ready: true as const,
    setup,
    siteType: goals.siteType,
    goals: goals.goals,
    events: goals.events,
    range: who.range,
    view,
    audience: {
      ...who.audience,
      countries: who.audience.countries.slice(0, 15),
      sources: who.audience.sources.map(({ name, sessions }) => ({
        name,
        sessions,
      })),
    },
    unit,
    /** Which of the optional sources had anything to say. */
    seen: {
      sections: goals.events.includes(CRO_EVENTS.section),
      adQueries: facts.adQueries.length > 0,
      marketPrices: facts.products.some((p) => p.marketPrice !== null),
      speed: speed.size > 0,
    },
    causes: siteCauses(facts),
    /** Read one by one by whoever shows this: each is a big page. */
    busiest: busiestPages(facts.cells),
    steps: facts.steps,
    pages: judge(facts.cells, unit, won)
      .filter((p) => p.sessions >= MIN_ROW_VISITS)
      .slice(0, 50),
    kinds: judge(
      regroup(facts.cells, (c) => pageKind(c.page)),
      unit,
      won,
    ),
    sources: sort(facts.sourceFunnels, (a, b) => b.sessions - a.sessions),
    visitors,
    adQueries: facts.adQueries.slice(0, 50),
    campaigns: facts.campaigns
      .filter((c) => c.sessions >= MIN_ROW_VISITS)
      .slice(0, 30),
    products: facts.products
      .filter((p) => p.views >= MIN_ROW_VISITS)
      .slice(0, 30),
    behaviour: facts.behaviour,
  };
}

const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

async function googleSearches(projectId: string, domain: string, path: string) {
  const bare = path.replace(/\/+$/, "");
  const { rows } = await GscService.getPerformance({
    projectId,
    dimensions: ["query"],
    dateRange: "last_28_days",
    filters: [
      {
        dimension: "page",
        operator: "includingRegex",
        expression: `^https?://(www\\.)?${literal(domain)}${literal(bare)}/?$`,
      },
    ],
    rowLimit: 30,
    dataState: "final",
  });
  return rows.flatMap((r) =>
    r.keys?.[0] && r.clicks > 0 ? [{ name: r.keys[0], clicks: r.clicks }] : [],
  );
}

const NO_ANALYTICS: PageAnalytics = {
  cells: [],
  steps: [],
  next: [],
  views: 0,
  devices: [],
  queries: [],
  campaigns: [],
  form: { starts: 0, submits: 0 },
  items: [],
};

async function getPage(input: {
  projectId: string;
  page: string;
  adText: string | null;
  view: CroView;
}) {
  const { projectId, adText, view } = input;
  const [domain, settings] = await Promise.all([
    requireDomain(projectId),
    CroRepository.getSettings(projectId),
  ]);
  const path = pathOf(input.page, domain);
  const ownKey = pageKey(path, domain) ?? `${domain}${path}`;

  let siteType: SiteType = settings?.siteType ?? "leads";
  let analytics = NO_ANALYTICS;
  let sources: string[] = [];
  let problem: ReturnType<typeof analyticsProblem> | null = null;
  try {
    const who = await readAudience(projectId, domain, view);
    sources = who.audience.sources.map((x) => x.name);
    const goals = await readGoals(projectId, who.range, who.filter, {
      siteType: settings?.siteType ?? null,
      goalEvent: settings?.goalEvent ?? null,
    });
    siteType = goals.siteType;
    analytics = await readPageAnalytics({
      projectId,
      path,
      range: who.range,
      site: who.filter,
      goals,
      script: {
        events: Object.values(CRO_EVENTS),
        dimension: `customEvent:${CRO_PARAM}`,
      },
    });
  } catch (error) {
    problem = analyticsProblem(error);
  }
  const [live, google, behaviour, speed, rivals, suggestions] =
    await Promise.all([
      readOwnPage(domain, path),
      optional("Search Console", googleSearches(projectId, domain, path), []),
      ClarityService.getBehaviour(projectId, ownKey),
      speedByPath(projectId),
      getRivals(projectId, ownKey),
      optional("rival pages", suggestRivals(projectId, domain, ownKey), []),
    ]);
  const offers = rivals.flatMap((r) => (r.offer ? [r.offer] : []));
  const unit = pickUnit(siteType, asFunnel(analytics.steps));
  const verdict =
    judge(analytics.cells, unit, analytics.steps.at(-1)?.site ?? 0).find(
      (v) => v.page === path,
    ) ?? null;
  const facts = {
    siteType,
    url: path,
    verdict,
    unit,
    steps: analytics.steps,
    views: analytics.views,
    onward: sumBy(analytics.next, (n) => n.views),
    live: live.ok ? live : null,
    queries: [
      ...analytics.queries.map((q) => ({ ...q, from: "ad" as const })),
      ...google.map((q) => ({
        name: q.name,
        sessions: q.clicks,
        conversions: 0,
        from: "google" as const,
      })),
    ],
    adText,
    sections: readSections(analytics.items),
    offer:
      live.ok && offers.length > 0 ? compareOffers(live.read, offers) : null,
    behaviour: byPath(behaviour),
    lcpMs: speed.get(pathOfKey(ownKey)) ?? null,
    form: analytics.form.starts > 0 ? analytics.form : null,
  };
  const known = new Set(rivals.map((r) => pageKey(r.url)));
  return {
    path,
    siteType,
    problem,
    causes: pageCauses(facts),
    verdict: facts.verdict,
    live: live.ok
      ? { ok: true as const, read: live.read }
      : { ok: false as const, reason: live.reason },
    view,
    sourceNames: sources,
    unit,
    steps: analytics.steps,
    next: analytics.next,
    views: analytics.views,
    sources: analytics.cells.filter((c) => c.page === path),
    devices: analytics.devices,
    campaigns: analytics.campaigns,
    queries: matchQueries(facts),
    sections: facts.sections,
    offer: facts.offer,
    rivals,
    suggestions: suggestions.filter((s) => !known.has(pageKey(s.url))),
  };
}

/** What one of the project's pages offers right now, or null. */
async function getOffer(projectId: string, page: string) {
  const domain = await requireDomain(projectId);
  const result = await readOwnPage(domain, pathOf(page, domain));
  return result.ok ? result.read : null;
}

/** For the settings cards: saved choices only, nothing read from outside. */
async function getSetup(projectId: string) {
  const settings = await CroRepository.getSettings(projectId);
  return {
    measurementId: settings?.measurementId ?? null,
    clarity: {
      connected: Boolean(settings?.clarityToken),
      syncedDay: settings?.claritySyncedDay ?? null,
      error: settings?.clarityError ?? null,
    },
  };
}

export const CroService = {
  getSetup,
  getSite,
  getPage,
  getOffer,
  addRivals,
  removeRival: CroRepository.removeRival,
  saveSettings: CroRepository.saveSettings,
};
