import { sort } from "remeda";
import { GbpClient } from "@/server/lib/gbpClient";
import { getGoogleAccessToken } from "@/server/features/google/googleOAuth";
import { GbpRepository } from "@/server/features/local-seo/repositories/GbpRepository";
import { GscPropertiesService } from "@/server/features/gsc/services/GscPropertiesService";
import { RankTrackingRepository } from "@/server/features/rank-tracking/repositories/RankTrackingRepository";
import { hasAiOverview } from "@/shared/ai-numbers/aiNumbers";
import { GBP_OAUTH_PROVIDER_ID } from "@/shared/gbp";
import { sameKeyword, termMatches } from "@/shared/keyword-surfaces/match";

const MAX_PROFILES = 12;

async function rankFor(projectId: string, keyword: string) {
  const configs = await RankTrackingRepository.getConfigsForProject(projectId);
  const rows = (
    await Promise.all(
      configs.map((config) =>
        RankTrackingRepository.getLatestSnapshotsForKeywords(config.id),
      ),
    )
  )
    .flat()
    .filter((row) => sameKeyword(row.keyword, keyword));
  if (rows.length === 0) return null;
  const positions = rows.flatMap((row) =>
    row.position === null ? [] : [row.position],
  );
  return {
    bestPosition: positions.length > 0 ? Math.min(...positions) : null,
    url: rows.find((row) => row.url)?.url ?? null,
    aiOverview: rows.some((row) => hasAiOverview(row.serpFeatures)),
    checkedAt:
      sort(
        rows.map((row) => row.checkedAt),
        (a, b) => a.localeCompare(b),
      ).at(-1) ?? null,
  };
}

async function profilesFor(projectId: string, keyword: string) {
  const links = (await GbpRepository.listLinks(projectId)).slice(
    0,
    MAX_PROFILES,
  );
  const now = new Date();
  const month = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return Promise.all(
    links.map(async (link) => {
      try {
        const token = await getGoogleAccessToken({
          userId: link.connectedByUserId,
          providerId: GBP_OAUTH_PROVIDER_ID,
          accountId: link.googleAccountId,
        });
        const terms = await GbpClient.getSearchKeywords(
          token,
          link.locationName,
          month.getFullYear(),
          month.getMonth() + 1,
        );
        const matched = terms.filter((t) => termMatches(keyword, t.keyword));
        return {
          title: link.title,
          impressions: matched.reduce(
            (sum, t) => sum + (t.impressions ?? 0),
            0,
          ),
          terms: matched.slice(0, 3).map((t) => t.keyword),
          error: null as string | null,
        };
      } catch {
        return {
          title: link.title,
          impressions: 0,
          terms: [] as string[],
          error: "Couldn't be read.",
        };
      }
    }),
  );
}

/** One keyword across every free surface we can read. */
async function getSurfaces(projectId: string, keyword: string) {
  const [search, rank, profiles] = await Promise.all([
    GscPropertiesService.queryAcross(projectId, keyword).catch(() => []),
    rankFor(projectId, keyword).catch(() => null),
    profilesFor(projectId, keyword).catch(() => []),
  ]);
  return {
    keyword,
    search: search.map((item) => ({
      id: item.property.id,
      siteUrl: item.property.siteUrl,
      platform: item.property.platform,
      platformHandle: item.property.platformHandle,
      clicks: item.totals?.clicks ?? 0,
      impressions: item.totals?.impressions ?? 0,
      position:
        item.totals && item.totals.impressions > 0
          ? item.totals.position
          : null,
      error: item.error,
    })),
    rank,
    profiles,
  };
}

export const KeywordSurfacesService = { getSurfaces };
