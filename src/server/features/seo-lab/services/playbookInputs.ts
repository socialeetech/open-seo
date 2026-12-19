import { reverse } from "remeda";
import { GbpClient } from "@/server/lib/gbpClient";
import { getGoogleAccessToken } from "@/server/features/google/googleOAuth";
import { GBP_OAUTH_PROVIDER_ID } from "@/shared/gbp";
import { GbpRepository } from "@/server/features/local-seo/repositories/GbpRepository";
import { Ga4ReportingService } from "@/server/features/ga4/services/Ga4ReportingService";
import { RankTrackingRepository } from "@/server/features/rank-tracking/repositories/RankTrackingRepository";
import {
  groupGaPages,
  groupLandingEngagement,
  groupScrolls,
} from "@/server/features/seo-lab/services/pageMetrics";
import { PageSpeedRepository } from "@/server/features/pagespeed/repositories/PageSpeedRepository";
import { hasAiOverview } from "@/shared/ai-numbers/aiNumbers";
import { overallRating } from "@/shared/pagespeed/rate";
import { settle } from "@/server/features/seo-lab/services/PageInsightsService";

// Extra reads for the playbook tasks (case studies, topic depth, Google
// profile landing page). All free sources: Analytics, the saved top 10 for
// tracked keywords, and the linked Google profiles. Each can fail without
// taking the Action plan down.

const MAX_PROFILES = 12;
const MAX_TITLES = 400;

async function engagement(projectId: string) {
  const [report, landing, scroll] = await Promise.all([
    Ga4ReportingService.runReport({
      projectId,
      kind: "page_performance",
      channel: "all",
      limit: 1000,
    }),
    // These two are extras: a property without them still gets the rest.
    settle(() =>
      Ga4ReportingService.runReport({
        projectId,
        kind: "landing_pages",
        channel: "organic_search",
        limit: 1000,
      }),
    ),
    settle(() =>
      Ga4ReportingService.runReport({
        projectId,
        kind: "page_scroll",
        channel: "all",
        limit: 1000,
      }),
    ),
  ]);
  const landings = groupLandingEngagement(landing.value?.rows ?? []);
  const scrolls = groupScrolls(scroll.value?.rows ?? []);
  // No scroll events at all means GA4 isn't recording them, not that nobody
  // scrolls, so scroll depth stays unknown.
  const scrollTracked = [...scrolls.values()].some((n) => n > 0);
  return [...groupGaPages(report.rows)].map(([key, g]) => ({
    key,
    views: g.views,
    avgSeconds: g.avgEngagementSeconds,
    keyEvents: g.keyEvents,
    sessions: landings.get(key)?.sessions ?? 0,
    engagementRate: landings.get(key)?.engagementRate ?? null,
    scrollRate:
      scrollTracked && g.views > 0
        ? Math.min(1, (scrolls.get(key) ?? 0) / g.views)
        : null,
  }));
}

async function competitorTitles(projectId: string, ownHost: string | null) {
  const configs = await RankTrackingRepository.getConfigsForProject(projectId);
  const rows = await RankTrackingRepository.getSerpResultsForConfigs(
    configs.map((c) => c.id),
  );
  const own = ownHost?.replace(/^www\./, "");
  const out: Array<{ domain: string; title: string }> = [];
  for (const row of rows) {
    const domain = row.domain.replace(/^www\./, "");
    if (!row.title || row.rank > 10 || (own && domain === own)) continue;
    out.push({ domain, title: row.title });
    if (out.length >= MAX_TITLES) break;
  }
  return out;
}

/** Lower-case place names from an address, most local (city) first. */
export function placesOf(address: string | null): string[] {
  if (!address) return [];
  const parts = address
    .split(",")
    .map((p) => p.trim().toLowerCase())
    .filter((p) => p.length >= 3 && !/\d/.test(p));
  return [...new Set(reverse(parts))].slice(0, 3);
}

async function profiles(projectId: string) {
  const links = (await GbpRepository.listLinks(projectId)).slice(
    0,
    MAX_PROFILES,
  );
  const out: Array<{
    name: string;
    title: string;
    website: string | null;
    places: string[];
  }> = [];
  for (const link of links) {
    const found = await settle(async () => {
      const token = await getGoogleAccessToken({
        userId: link.connectedByUserId,
        providerId: GBP_OAUTH_PROVIDER_ID,
        accountId: link.googleAccountId,
      });
      return GbpClient.getLocation(token, link.locationName);
    });
    if (!found.value) continue;
    out.push({
      name: link.trackerId,
      title: found.value.title,
      website: found.value.website,
      places: placesOf(found.value.address),
    });
  }
  return out;
}

/** Tracked searches that show an AI answer, with our best spot on each. */
async function aiKeywords(projectId: string) {
  const configs = await RankTrackingRepository.getConfigsForProject(projectId);
  const rows = (
    await Promise.all(
      configs.map((c) =>
        RankTrackingRepository.getLatestSnapshotsForKeywords(c.id),
      ),
    )
  ).flat();
  const best = new Map<
    string,
    {
      keyword: string;
      position: number | null;
      url: string | null;
      ai: boolean;
    }
  >();
  for (const row of rows) {
    const key = row.keyword.trim().toLowerCase();
    const seen = best.get(key);
    const better =
      row.position !== null &&
      (seen?.position === null ||
        seen === undefined ||
        row.position < seen.position);
    best.set(key, {
      keyword: key,
      position: better ? row.position : (seen?.position ?? row.position),
      url: better ? row.url : (seen?.url ?? row.url),
      ai: (seen?.ai ?? false) || hasAiOverview(row.serpFeatures),
    });
  }
  return [...best.values()]
    .filter((k) => k.ai)
    .map(({ keyword, position, url }) => ({ keyword, position, url }));
}

/** Pages whose newest mobile speed check isn't good. */
async function slowPages(projectId: string) {
  const runs = await PageSpeedRepository.listRuns(projectId, 200);
  const seen = new Set<string>();
  const out: Array<{
    url: string;
    score: number | null;
    lcpMs: number | null;
    rating: "needs_work" | "poor";
    opportunities: Array<{ title: string; savingsMs: number }>;
  }> = [];
  for (const run of runs) {
    if (run.strategy !== "mobile" || seen.has(run.url)) continue;
    seen.add(run.url);
    const rating = overallRating(run);
    if (rating !== "poor" && rating !== "needs_work") continue;
    out.push({
      url: run.url,
      score: run.score,
      lcpMs: run.lcpMs,
      rating,
      opportunities: parseOpportunities(run.opportunities).slice(0, 3),
    });
  }
  return out;
}

function parseOpportunities(raw: string) {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item: unknown) => {
      if (typeof item !== "object" || item === null) return [];
      const title = "title" in item ? item.title : null;
      const savingsMs = "savingsMs" in item ? item.savingsMs : 0;
      return typeof title === "string"
        ? [{ title, savingsMs: typeof savingsMs === "number" ? savingsMs : 0 }]
        : [];
    });
  } catch {
    return [];
  }
}

export async function getPlaybookInputs(
  projectId: string,
  siteUrl: string | null,
) {
  let host: string | null = null;
  try {
    host = siteUrl ? new URL(siteUrl).hostname : null;
  } catch {
    host = null;
  }
  const [ga, titles, gbp, ai, speed] = await Promise.all([
    settle(() => engagement(projectId)),
    settle(() => competitorTitles(projectId, host)),
    settle(() => profiles(projectId)),
    settle(() => aiKeywords(projectId)),
    settle(() => slowPages(projectId)),
  ]);
  return {
    engagement: ga.value ?? [],
    competitorTitles: titles.value ?? [],
    gbp: gbp.value ?? [],
    aiKeywords: ai.value ?? [],
    speed: speed.value ?? [],
    ga4Read: ga.value !== null,
  };
}
