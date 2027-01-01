import { sort } from "remeda";
import { CRO_DAYS } from "@/server/features/cro/analyticsReports";
import { readGoals, type Goals } from "@/server/features/cro/goals";
import {
  readPageAnalytics,
  type PageAnalytics,
} from "@/server/features/cro/pageAnalytics";
import { readSiteAnalytics } from "@/server/features/cro/siteAnalytics";
import { ClarityService } from "@/server/features/cro/ClarityService";
import { CroRepository } from "@/server/features/cro/CroRepository";
import { readPage } from "@/server/features/cro/readPage";
import {
  addRivals,
  getRivals,
  pathOf,
  requireDomain,
  suggestRivals,
} from "@/server/features/cro/rivals";
import { GscService } from "@/server/features/gsc/services/GscService";
import { MerchantConnectionRepository } from "@/server/features/merchant/repositories/MerchantConnectionRepository";
import { PageSpeedRepository } from "@/server/features/pagespeed/repositories/PageSpeedRepository";
import { AppError, describeError } from "@/server/lib/errors";
import { Ga4ReportError } from "@/server/lib/ga4Errors";
import { createMerchantClient } from "@/server/lib/merchantClient";
import { compareOffers } from "@/shared/cro/offer";
import { matchQueries, pageCauses } from "@/shared/cro/pageCauses";
import { CRO_EVENTS, CRO_PARAM, readSections } from "@/shared/cro/sections";
import { siteCauses } from "@/shared/cro/siteCauses";
import {
  type Behaviour,
  type ProductRow,
  type SiteFacts,
  type SiteType,
} from "@/shared/cro/types";
import { judgePages, judgeSources } from "@/shared/cro/verdict";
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

/** Adds Google's market price to the products people looked at. */
async function withMarketPrices(
  projectId: string,
  products: ProductRow[],
): Promise<ProductRow[]> {
  if (products.length === 0) return products;
  const connection =
    await MerchantConnectionRepository.getByProjectId(projectId);
  if (!connection) return products;
  const prices = await createMerchantClient({
    userId: connection.connectedByUserId,
    googleAccountId: connection.googleAccountId,
  }).getPriceBenchmarks(connection.merchantId);
  const byId = new Map(prices.map((p) => [p.offerId.toLowerCase(), p]));
  const byTitle = new Map(prices.map((p) => [p.title.toLowerCase(), p]));
  return products.map((product) => {
    const found =
      byId.get(product.id.toLowerCase()) ??
      byTitle.get(product.name.toLowerCase());
    return found
      ? {
          ...product,
          price: found.price,
          marketPrice: found.marketPrice,
          currency: found.currency,
        }
      : product;
  });
}

const byPath = (rows: Behaviour[]) =>
  rows.map((b) => ({ ...b, page: pathOfKey(b.page) }));

async function getSite(projectId: string) {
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
  let goals: Goals;
  let analytics: Awaited<ReturnType<typeof readSiteAnalytics>>;
  try {
    goals = await readGoals(projectId, domain, {
      siteType: setup.siteType,
      goalEvent: setup.goalEvent,
    });
    analytics = await readSiteAnalytics(projectId, domain, goals);
  } catch (error) {
    return { ready: false as const, setup, problem: analyticsProblem(error) };
  }
  const visited = new Set(analytics.cells.map((c) => c.page));
  const facts: SiteFacts = {
    ...analytics,
    siteType: goals.siteType,
    goals: goals.goals,
    emptyGoals: goals.emptyGoals,
    products: await optional(
      "market prices",
      withMarketPrices(projectId, analytics.products),
      analytics.products,
    ),
    behaviour: byPath(behaviour),
    slowPages: sort(
      [...speed].flatMap(([page, lcpMs]) =>
        visited.has(page) || visited.has(`${page}/`) ? [{ page, lcpMs }] : [],
      ),
      (a, b) => b.lcpMs - a.lcpMs,
    ),
  };
  return {
    ready: true as const,
    setup,
    siteType: goals.siteType,
    goals: goals.goals,
    events: goals.events,
    range: goals.range,
    days: CRO_DAYS,
    /** Which of the optional sources had anything to say. */
    seen: {
      sections: goals.events.includes(CRO_EVENTS.section),
      adQueries: facts.adQueries.length > 0,
      marketPrices: facts.products.some((p) => p.marketPrice !== null),
      speed: speed.size > 0,
    },
    causes: siteCauses(facts),
    steps: facts.steps,
    pages: judgePages(facts.cells).slice(0, 100),
    sources: judgeSources(facts.cells),
    adQueries: facts.adQueries.slice(0, 100),
    campaigns: facts.campaigns.slice(0, 50),
    products: facts.products.slice(0, 50),
    behaviour: facts.behaviour,
  };
}

/** Some sites only answer on "www". */
async function readOwnPage(domain: string, path: string) {
  const first = await readPage(`https://${domain}${path}`);
  if (first.ok) return first;
  const second = await readPage(`https://www.${domain}${path}`);
  return second.ok ? second : first;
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
}) {
  const { projectId, adText } = input;
  const [domain, settings] = await Promise.all([
    requireDomain(projectId),
    CroRepository.getSettings(projectId),
  ]);
  const path = pathOf(input.page, domain);
  const ownKey = pageKey(path, domain) ?? `${domain}${path}`;

  let siteType: SiteType = settings?.siteType ?? "leads";
  let analytics = NO_ANALYTICS;
  let problem: ReturnType<typeof analyticsProblem> | null = null;
  try {
    const goals = await readGoals(projectId, domain, {
      siteType: settings?.siteType ?? null,
      goalEvent: settings?.goalEvent ?? null,
    });
    siteType = goals.siteType;
    analytics = await readPageAnalytics({
      projectId,
      domain,
      path,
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
  const facts = {
    siteType,
    url: path,
    verdict: judgePages(analytics.cells).find((v) => v.page === path) ?? null,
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
  addRivals,
  removeRival: CroRepository.removeRival,
  saveSettings: CroRepository.saveSettings,
};
