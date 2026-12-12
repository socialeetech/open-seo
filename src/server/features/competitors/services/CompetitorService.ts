import { AppError } from "@/server/lib/errors";
import { ProjectContextRepository } from "@/server/features/project-context/repositories/ProjectContextRepository";
import { RankTrackingRepository } from "@/server/features/rank-tracking/repositories/RankTrackingRepository";
import {
  bareDomain,
  summarizeOverlap,
} from "@/server/features/competitors/services/competitorOverlap";

const MAX_ROWS = 100;

/** Who ranks in the top 10 across every tracker of the project. */
async function getOverview(projectId: string) {
  const configs = await RankTrackingRepository.getConfigsForProject(projectId);
  const configIds = configs.map((config) => config.id);
  const [serp, keywordLists, tracked] = await Promise.all([
    RankTrackingRepository.getSerpResultsForConfigs(configIds),
    Promise.all(
      configIds.map((id) => RankTrackingRepository.getKeywordsForConfig(id)),
    ),
    ProjectContextRepository.listCompetitors(projectId),
  ]);

  const keywordText = new Map<string, string>();
  for (const list of keywordLists) {
    for (const keyword of list) keywordText.set(keyword.id, keyword.keyword);
  }
  const overlap = summarizeOverlap({
    rows: serp,
    keywordText,
    ownDomains: configs.map((config) => config.domain),
    limit: MAX_ROWS,
  });
  const trackedDomains = new Set(tracked.map((row) => bareDomain(row.domain)));
  const byDomain = new Map(overlap.rows.map((row) => [row.domain, row]));
  const lastChecked = serp.reduce<string | null>(
    (latest, row) =>
      latest === null || row.checkedAt > latest ? row.checkedAt : latest,
    null,
  );

  return {
    trackers: configs.length,
    trackedKeywords: keywordText.size,
    keywordsWithResults: overlap.keywordsWithResults,
    lastCheckedAt: lastChecked,
    rows: overlap.rows.map((row) => ({
      ...row,
      tracked: trackedDomains.has(row.domain),
    })),
    tracked: tracked.map((row) => {
      const stats = byDomain.get(bareDomain(row.domain));
      return {
        domain: row.domain,
        name: row.name,
        notes: row.notes,
        keywords: stats?.keywords ?? 0,
        avgRank: stats?.avgRank ?? null,
        topUrl: stats?.topUrl ?? null,
      };
    }),
  };
}

/** The saved top 10 of one tracked keyword, marking rivals already added. */
async function getKeywordTopResults(input: {
  projectId: string;
  configId: string;
  trackingKeywordId: string;
  device: "desktop" | "mobile";
}) {
  const config = await RankTrackingRepository.getConfigById({
    configId: input.configId,
    projectId: input.projectId,
  });
  if (!config) {
    throw new AppError("NOT_FOUND", "Rank tracker not found");
  }
  const [rows, tracked] = await Promise.all([
    RankTrackingRepository.getSerpResultsForKeyword(
      input.configId,
      input.trackingKeywordId,
      input.device,
    ),
    ProjectContextRepository.listCompetitors(input.projectId),
  ]);
  const trackedDomains = new Set(tracked.map((row) => bareDomain(row.domain)));
  const own = bareDomain(config.domain);
  return rows.map((row) => ({
    rank: row.rank,
    domain: row.domain,
    url: row.url,
    title: row.title,
    checkedAt: row.checkedAt,
    isOwn: row.domain === own || row.domain.endsWith(`.${own}`),
    tracked: trackedDomains.has(row.domain),
  }));
}

export const CompetitorService = { getOverview, getKeywordTopResults };
