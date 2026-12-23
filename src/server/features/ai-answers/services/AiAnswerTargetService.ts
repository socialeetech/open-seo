import { BingService } from "@/server/features/bing/BingService";
import { AiNumbersService } from "@/server/features/ai-numbers/services/AiNumbersService";
import { GscService } from "@/server/features/gsc/services/GscService";
import { SiteScanService } from "@/server/features/seo-lab/services/SiteScanService";
import { attempt } from "@/server/lib/attempt";
import {
  answerDemand,
  buildTargets,
  pageKey,
  siteBlockers,
  type QueryInput,
} from "@/shared/ai-answers/targets";

const DAY = 86_400_000;
const WINDOW_DAYS = 28;
// Search Console data trails by about three days.
const LAG_DAYS = 3;

function day(offset: number): string {
  return new Date(Date.now() - offset * DAY).toISOString().slice(0, 10);
}

type SourceState = {
  name: string;
  state: "read" | "not_connected" | "failed";
  note: string;
};

function failure(name: string, error: Error): SourceState {
  const missing =
    error.name === "GscNotConnectedError" || /connect/i.test(error.message);
  return {
    name,
    state: missing ? "not_connected" : "failed",
    note: error.message,
  };
}

/**
 * The questions and lists people search for that AI tools answer too, ranked by
 * how much there is to win and what to change on the page that should answer
 * each. Built from Search Console, Bing and the page scan the project already
 * has, so it spends no credits.
 */
async function get(input: {
  projectId: string;
  limit: number;
  withPageChecks: boolean;
}) {
  const currentEnd = day(LAG_DAYS);
  const currentStart = day(LAG_DAYS + WINDOW_DAYS - 1);
  const previousEnd = day(LAG_DAYS + WINDOW_DAYS);
  const previousStart = day(LAG_DAYS + 2 * WINDOW_DAYS - 1);
  const [gsc, gscBefore, bing, readiness, numbers] = await Promise.all([
    attempt(() =>
      GscService.getPerformance({
        projectId: input.projectId,
        dimensions: ["query", "page"],
        startDate: currentStart,
        endDate: currentEnd,
        rowLimit: 5000,
      }),
    ),
    attempt(() =>
      GscService.getPerformance({
        projectId: input.projectId,
        dimensions: ["query"],
        startDate: previousStart,
        endDate: previousEnd,
        rowLimit: 5000,
      }),
    ),
    attempt(() => BingService.getSummary(input.projectId, WINDOW_DAYS, 300)),
    input.withPageChecks
      ? attempt(() => SiteScanService.getAeoReadiness(input.projectId))
      : Promise.resolve(null),
    attempt(() => AiNumbersService.getNumbers(input.projectId)),
  ]);

  const sources: SourceState[] = [];
  const rows: QueryInput[] = [];

  if (gsc instanceof Error) {
    sources.push(failure("Google Search Console", gsc));
  } else {
    for (const row of gsc.rows) {
      const [query, page] = row.keys ?? [];
      if (!query || !page) continue;
      rows.push({
        query,
        page,
        clicks: row.clicks,
        impressions: row.impressions,
        position: row.position ?? null,
        source: "google",
      });
    }
    sources.push({
      name: "Google Search Console",
      state: "read",
      note: `${gsc.rows.length} query and page rows, last ${WINDOW_DAYS} days.`,
    });
  }

  if (bing instanceof Error) {
    sources.push(failure("Bing Webmaster", bing));
  } else if (!bing.connected || !bing.summary) {
    sources.push({
      name: "Bing Webmaster",
      state: "not_connected",
      note: "Bing feeds ChatGPT search and Copilot. Add BING_WEBMASTER_API_KEY to see its queries.",
    });
  } else {
    for (const q of bing.summary.queries) {
      rows.push({
        query: q.label,
        page: null,
        clicks: q.clicks,
        impressions: q.impressions,
        position: q.position,
        source: "bing",
      });
    }
    sources.push({
      name: "Bing Webmaster",
      state: "read",
      note: `${bing.summary.queries.length} queries, last ${WINDOW_DAYS} days.`,
    });
  }

  let checksByPage: Map<string, Record<string, boolean>> | null = null;
  let blockers: string[] = [];
  if (readiness instanceof Error) {
    sources.push(failure("AI readiness scan", readiness));
  } else if (readiness) {
    checksByPage = new Map(
      readiness.pages.map((p) => [pageKey(p.url), p.checks]),
    );
    blockers = siteBlockers({
      crawlers: readiness.site.crawlers,
      indexnow: readiness.site.indexnow,
      sitemapReachable: readiness.site.sitemapReachable,
    });
    sources.push({
      name: "AI readiness scan",
      state: "read",
      note: `${readiness.pages.length} pages checked, plus robots.txt and IndexNow.`,
    });
  }

  const targets = buildTargets({ rows, checksByPage });
  const open = targets.filter((t) => t.state !== "winning");
  const demandNow = answerDemand(rows.filter((r) => r.source === "google"));
  const demandBefore =
    gscBefore instanceof Error
      ? null
      : answerDemand(
          gscBefore.rows.map((r) => ({
            query: r.keys?.[0] ?? "",
            impressions: r.impressions,
            clicks: r.clicks,
          })),
        );

  return {
    sources,
    siteBlockers: blockers,
    counts: {
      noPage: targets.filter((t) => t.state === "no_page").length,
      notRanking: targets.filter((t) => t.state === "not_ranking").length,
      weakAnswer: targets.filter((t) => t.state === "weak_answer").length,
      winning: targets.filter((t) => t.state === "winning").length,
    },
    demand: { now: demandNow, before: demandBefore },
    aiVisits:
      numbers instanceof Error || !numbers.visits.connected
        ? null
        : { total: numbers.visits.total, sources: numbers.visits.sources },
    targets: open.slice(0, input.limit),
    totalTargets: open.length,
  };
}

export const AiAnswerTargetService = { get };
