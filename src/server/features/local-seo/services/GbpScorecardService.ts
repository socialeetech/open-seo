import { sort } from "remeda";
import { AppError } from "@/server/lib/errors";
import { GbpClient } from "@/server/lib/gbpClient";
import { getGoogleAccessToken } from "@/server/features/google/googleOAuth";
import { GbpExtraLocationRepository } from "@/server/features/local-seo/repositories/GbpExtraLocationRepository";
import { GbpRepository } from "@/server/features/local-seo/repositories/GbpRepository";
import { GbpScoreRepository } from "@/server/features/local-seo/repositories/GbpScoreRepository";
import { LocalSeoRepository } from "@/server/features/local-seo/repositories/LocalSeoRepository";
import { LocalSetupRepository } from "@/server/features/local-seo/repositories/localSetupQueries";
import { LocalAuditService } from "@/server/features/local-seo/services/LocalAuditService";
import { GBP_OAUTH_PROVIDER_ID } from "@/shared/gbp";
import { pageText } from "@/shared/gbp/nap";
import { parseScoreDetail } from "@/shared/gbp/scoreDetail";
import type { CategoryCandidate } from "@/shared/gbp/review";
import { buildScorecard } from "@/shared/gbp/scorecard";
import type { KeywordSet } from "@/shared/gbp/scoreTypes";
import { keywordCore } from "@/shared/gbp/text";
import type { GbpLocation } from "@/shared/gbp/types";

const MAX_KEYWORDS = 10;
const MAX_CATEGORY_TERMS = 3;
const MAX_GOOGLE_TERMS = 5;
// Enough to compare with about a month back; more would be a lot of rows for a big brand.
const HISTORY_DAYS = 70;
const DAY_MS = 86_400_000;

type Source = {
  accountName: string;
  locationName: string;
  title: string;
  connectedByUserId: string;
  googleAccountId: string;
  trackerId: string | null;
};

/** Every profile on the project: the ones linked to a tracker and the extras. */
async function sources(projectId: string): Promise<Source[]> {
  const [links, extras] = await Promise.all([
    GbpRepository.listLinks(projectId),
    GbpExtraLocationRepository.listByProjectId(projectId),
  ]);
  const seen = new Set<string>();
  const out: Source[] = [];
  for (const l of links) {
    seen.add(l.locationName);
    out.push({ ...l, trackerId: l.trackerId });
  }
  for (const x of extras) {
    if (!seen.has(x.locationName)) out.push({ ...x, trackerId: null });
  }
  return out;
}

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** The searches to look categories up by, kept next to the keyword they came from. */
function categoryLookups(keywords: string[], location: GbpLocation) {
  const seen = new Set<string>();
  const out: Array<{ keyword: string; query: string }> = [];
  for (const keyword of keywords) {
    const query = keywordCore(keyword, location.address).join(" ");
    if (!query || seen.has(query)) continue;
    seen.add(query);
    out.push({ keyword, query });
  }
  return out.slice(0, MAX_CATEGORY_TERMS);
}

async function getScorecard(projectId: string, locationName: string) {
  const all = await sources(projectId);
  const source = all.find((s) => s.locationName === locationName);
  if (!source)
    throw new AppError(
      "VALIDATION_ERROR",
      "That profile isn't linked to this project.",
    );
  const token = await getGoogleAccessToken({
    userId: source.connectedByUserId,
    providerId: GBP_OAUTH_PROVIDER_ID,
    accountId: source.googleAccountId,
  });
  const warnings: string[] = [];
  const settle = async <T>(label: string, run: () => Promise<T>) => {
    try {
      return await run();
    } catch (error) {
      warnings.push(
        `${label}: ${error instanceof AppError ? error.message : "couldn't be read."}`,
      );
      return null;
    }
  };
  const now = new Date();
  const location = await GbpClient.getLocation(token, source.locationName);
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);

  let keywords: KeywordSet;
  if (source.trackerId) {
    const tracked = await LocalSeoRepository.getKeywords(source.trackerId);
    keywords = {
      list: tracked.slice(0, MAX_KEYWORDS).map((k) => k.keyword),
      source: "tracked",
    };
  } else {
    // No tracker here, so use what Google says people searched to find it.
    const terms = await settle("Search terms", () =>
      GbpClient.getSearchKeywords(
        token,
        source.locationName,
        lastMonth.getFullYear(),
        lastMonth.getMonth() + 1,
      ),
    );
    const ranked = sort(
      (terms ?? []).filter((t) => (t.impressions ?? 0) > 0),
      (a, b) => (b.impressions ?? 0) - (a.impressions ?? 0),
    );
    const top = ranked.slice(0, MAX_GOOGLE_TERMS).map((t) => t.keyword);
    keywords = { list: top, source: "google" };
  }

  const [reviews, posts, media, siteText, candidates, citations] =
    await Promise.all([
      settle("Reviews", () =>
        GbpClient.listReviews(token, source.accountName, source.locationName),
      ),
      settle("Posts", () =>
        GbpClient.listPosts(token, source.accountName, source.locationName),
      ),
      settle("Photos", () =>
        GbpClient.listMedia(token, source.accountName, source.locationName),
      ),
      location.website
        ? settle("Website", async () =>
            pageText(
              await LocalAuditService.fetchHomepage(location.website ?? ""),
            ),
          )
        : Promise.resolve(null),
      settle("Categories", () =>
        Promise.all(
          categoryLookups(keywords.list, location).map(
            async ({ keyword, query }): Promise<CategoryCandidate> => ({
              term: keyword.toLowerCase(),
              categories: await GbpClient.searchCategories(token, query, "IN"),
            }),
          ),
        ),
      ),
      source.trackerId
        ? LocalSetupRepository.listCitations(projectId, source.trackerId)
        : Promise.resolve([]),
    ]);

  const scorecard = buildScorecard({
    location,
    keywords,
    reviews,
    posts,
    media,
    siteText,
    citations,
    categoryCandidates: candidates ?? [],
    now,
  });
  const result = {
    locationName: source.locationName,
    title: location.title,
    mapsUrl: location.mapsUrl,
    keywordSource: keywords.source,
    scorecard,
    warnings,
    checkedAt: now.toISOString(),
  };
  if (scorecard.score !== null) {
    // The history is a convenience: never fail the read because it didn't save.
    await GbpScoreRepository.save({
      projectId,
      locationName: source.locationName,
      title: location.title,
      day: isoDay(now),
      score: scorecard.score,
      checks: JSON.stringify(
        Object.fromEntries(
          scorecard.checks.map((c) => [
            c.id,
            c.points === null ? null : Math.round(c.points * 100),
          ]),
        ),
      ),
      detail: JSON.stringify({
        title: location.title,
        mapsUrl: location.mapsUrl,
        keywordSource: keywords.source,
        scorecard,
        warnings,
      }),
    }).catch(() => undefined);
  }
  return result;
}

/** The last scorecard we saved for a profile, with no Google calls. Null when
 *  it was scored before details were kept, so the caller reads it fresh. */
async function getSavedScorecard(projectId: string, locationName: string) {
  const saved = await GbpScoreRepository.latestDetail(projectId, locationName);
  const detail = parseScoreDetail(saved?.detail ?? null);
  if (!saved || !detail) return null;
  return {
    locationName,
    title: detail.title,
    mapsUrl: detail.mapsUrl ?? null,
    keywordSource: detail.keywordSource,
    scorecard: detail.scorecard,
    warnings: detail.warnings,
    scoredOn: saved.day,
  };
}

/** Each profile with its saved scores, newest last. Reads our own table only. */
async function listProfiles(projectId: string) {
  const [all, rows] = await Promise.all([
    sources(projectId),
    GbpScoreRepository.listSince(
      projectId,
      isoDay(new Date(Date.now() - HISTORY_DAYS * DAY_MS)),
    ),
  ]);
  return all.map((s) => ({
    locationName: s.locationName,
    title: s.title,
    trackerId: s.trackerId,
    history: sort(
      rows
        .filter((r) => r.locationName === s.locationName)
        .map((r) => ({ day: r.day, score: r.score })),
      (a, b) => a.day.localeCompare(b.day),
    ),
  }));
}

/** Every linked profile's location name, in a steady order so a round that
 *  spans several cron ticks can pick up where it left off. */
async function locationNames(projectId: string) {
  const all = await sources(projectId);
  return sort(
    all.map((s) => s.locationName),
    (a, b) => a.localeCompare(b),
  );
}

export const GbpScorecardService = {
  getScorecard,
  getSavedScorecard,
  listProfiles,
  locationNames,
};
