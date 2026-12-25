import { AppError } from "@/server/lib/errors";
import { GbpClient } from "@/server/lib/gbpClient";
import { getGoogleAccessToken } from "@/server/features/google/googleOAuth";
import { hasGoogleOAuthConfig } from "@/server/features/google/oauth-config";
import { GbpExtraLocationRepository } from "@/server/features/local-seo/repositories/GbpExtraLocationRepository";
import { GbpRepository } from "@/server/features/local-seo/repositories/GbpRepository";
import { LocalSeoRepository } from "@/server/features/local-seo/repositories/LocalSeoRepository";
import { SeoTaskRepository } from "@/server/features/seo-lab/repositories/SeoTaskRepository";
import { isOtherBusiness } from "@/shared/gbp/match";
import {
  GBP_OAUTH_PROVIDER_ID,
  GBP_POST_MAX_CHARS,
  type GbpCtaType,
} from "@/shared/gbp";
import { postIdeas } from "@/shared/gbp/postIdeas";
import {
  reviewProfile,
  sortFindings,
  type CategoryCandidate,
} from "@/shared/gbp/review";
import type { GbpLocation } from "@/shared/gbp/types";

const INSIGHT_DAYS = 56;
// Performance data trails the calendar by a couple of days.
const INSIGHT_LAG_DAYS = 3;
const MAX_CATEGORY_TERMS = 3;
const MAX_KEYWORDS = 10;
const DAY_MS = 86_400_000;

async function requireTracker(projectId: string, trackerId: string) {
  const tracker = await LocalSeoRepository.getTracker(projectId, trackerId);
  if (!tracker)
    throw new AppError(
      "VALIDATION_ERROR",
      "Local SEO tracker not found in this project.",
    );
  return tracker;
}

async function requireLink(projectId: string, trackerId: string) {
  const link = await GbpRepository.getLink(projectId, trackerId);
  if (!link)
    throw new AppError(
      "VALIDATION_ERROR",
      "Link a Google Business Profile to this business first.",
    );
  return link;
}

/** Another business's reviews and categories make wrong tasks, so they go too. */
async function requireSameBusiness(
  projectId: string,
  tracker: Awaited<ReturnType<typeof requireTracker>>,
  location: GbpLocation,
) {
  if (!isOtherBusiness(tracker, location)) return;
  await SeoTaskRepository.withdrawProfileTasks(projectId, tracker.id);
  throw new AppError(
    "VALIDATION_ERROR",
    `The linked Business Profile is "${location.title}", but this tracker follows "${tracker.title}". Unlink it and pick the matching profile.`,
  );
}

function tokenFor(link: {
  connectedByUserId: string;
  googleAccountId: string;
}) {
  return getGoogleAccessToken({
    userId: link.connectedByUserId,
    providerId: GBP_OAUTH_PROVIDER_ID,
    accountId: link.googleAccountId,
  });
}

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

async function getStatus(projectId: string, trackerId: string, userId: string) {
  await requireTracker(projectId, trackerId);
  const [configured, grant, link, extras, links] = await Promise.all([
    hasGoogleOAuthConfig(),
    GbpRepository.getGrant(userId),
    GbpRepository.getLink(projectId, trackerId),
    GbpExtraLocationRepository.listByProjectId(projectId),
    GbpRepository.listLinks(projectId),
  ]);
  return {
    configured,
    connected: grant !== null,
    extras: extras.map((x) => ({
      locationName: x.locationName,
      accountName: x.accountName,
      title: x.title,
    })),
    // Locations other trackers already use, so the picker leaves them out.
    takenElsewhere: links
      .filter((l) => l.trackerId !== trackerId)
      .map((l) => l.locationName),
    link: link
      ? {
          title: link.title,
          locationName: link.locationName,
          createdAt: link.createdAt,
        }
      : null,
  };
}

/** The connection and the linked profiles for the whole project, before any business is tracked. */
async function getProjectStatus(projectId: string, userId: string) {
  const [configured, grant, extras, links] = await Promise.all([
    hasGoogleOAuthConfig(),
    GbpRepository.getGrant(userId),
    GbpExtraLocationRepository.listByProjectId(projectId),
    GbpRepository.listLinks(projectId),
  ]);
  return {
    configured,
    connected: grant !== null,
    extras: extras.map((x) => ({
      locationName: x.locationName,
      accountName: x.accountName,
      title: x.title,
    })),
    // Locations a tracker already uses: they count already, so the picker leaves them out.
    linked: links.map((l) => ({
      locationName: l.locationName,
      title: l.title,
    })),
  };
}

/** Every location in every account the signed-in Google user manages. */
async function listLocations(userId: string) {
  const grant = await GbpRepository.getGrant(userId);
  if (!grant)
    throw new AppError(
      "VALIDATION_ERROR",
      "Connect Google Business Profile first.",
    );
  const token = await getGoogleAccessToken({
    userId,
    providerId: GBP_OAUTH_PROVIDER_ID,
    accountId: grant.accountId,
  });
  const accounts = await GbpClient.listAccounts(token);
  // One account failing (no access, quota) shouldn't hide all the others.
  const settled = await Promise.allSettled(
    accounts.map(async (a) =>
      (await GbpClient.listLocations(token, a.name)).map((location) => ({
        accountName: a.name,
        accountLabel: a.label,
        location,
      })),
    ),
  );
  const failed = settled.find((r) => r.status === "rejected");
  if (failed && settled.every((r) => r.status === "rejected")) {
    throw failed.reason;
  }
  const lists = settled.flatMap((result) => {
    if (result.status === "fulfilled") return [result.value];
    console.error("GBP account listing failed", result.reason);
    return [];
  });
  return lists.flat();
}

async function linkLocation(input: {
  projectId: string;
  trackerId: string;
  userId: string;
  accountName: string;
  locationName: string;
}) {
  const tracker = await requireTracker(input.projectId, input.trackerId);
  const grant = await GbpRepository.getGrant(input.userId);
  if (!grant)
    throw new AppError(
      "VALIDATION_ERROR",
      "Connect Google Business Profile first.",
    );
  const token = await getGoogleAccessToken({
    userId: input.userId,
    providerId: GBP_OAUTH_PROVIDER_ID,
    accountId: grant.accountId,
  });
  // Reading it proves this Google user really manages the location.
  const location = await GbpClient.getLocation(token, input.locationName);
  if (isOtherBusiness(tracker, location))
    throw new AppError(
      "VALIDATION_ERROR",
      `"${location.title}" is a different business from "${tracker.title}", which this tracker follows. Pick the matching profile.`,
    );
  await GbpRepository.saveLink({
    id: crypto.randomUUID(),
    projectId: input.projectId,
    trackerId: input.trackerId,
    connectedByUserId: input.userId,
    googleAccountId: grant.accountId,
    accountName: input.accountName,
    locationName: input.locationName,
    title: location.title,
  });
}

// Brands run to hundreds of stores. Totals and the monthly view read them in pages.
export const MAX_EXTRA_GBP_LOCATIONS = 300;

/** Sets the further Business Profile locations this member adds beside the
 *  location linked to the tracker. They feed the combined totals. */
async function setExtraLocations(input: {
  projectId: string;
  userId: string;
  locations: { accountName: string; locationName: string }[];
}) {
  const grant = await GbpRepository.getGrant(input.userId);
  if (!grant)
    throw new AppError(
      "VALIDATION_ERROR",
      "Connect Google Business Profile first.",
    );
  const linked = new Set(
    (await GbpRepository.listLinks(input.projectId)).map((l) => l.locationName),
  );
  const wanted = new Map<
    string,
    { accountName: string; locationName: string }
  >();
  for (const location of input.locations) {
    if (!linked.has(location.locationName))
      wanted.set(location.locationName, location);
  }
  if (wanted.size > MAX_EXTRA_GBP_LOCATIONS)
    throw new AppError(
      "VALIDATION_ERROR",
      `Add up to ${MAX_EXTRA_GBP_LOCATIONS} more profiles beside the linked ones.`,
    );
  // One listing gives every title and proves this Google user manages each
  // location, without a Google call per store.
  const managed = new Map(
    (await listLocations(input.userId)).map((r) => [r.location.name, r]),
  );
  const rows = [];
  for (const location of wanted.values()) {
    const read = managed.get(location.locationName);
    if (!read)
      throw new AppError(
        "VALIDATION_ERROR",
        "One of those profiles isn't managed by your Google account.",
      );
    rows.push({
      id: crypto.randomUUID(),
      projectId: input.projectId,
      connectedByUserId: input.userId,
      googleAccountId: grant.accountId,
      accountName: read.accountName,
      locationName: location.locationName,
      title: read.location.title,
    });
  }
  await GbpExtraLocationRepository.replaceForUser(
    input.projectId,
    input.userId,
    rows,
  );
  return { saved: rows.length };
}

async function unlink(projectId: string, trackerId: string) {
  await requireTracker(projectId, trackerId);
  await GbpRepository.deleteLink(projectId, trackerId);
  await SeoTaskRepository.withdrawProfileTasks(projectId, trackerId);
}

/** The search terms to look categories up by: the keywords without the place. */
function categoryTerms(keywords: string[], location: GbpLocation): string[] {
  const place = new Set(
    (location.address ?? "")
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length > 2),
  );
  const terms = keywords.map((k) =>
    k
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => !place.has(w) && !["in", "near", "me", "best"].includes(w))
      .join(" ")
      .trim(),
  );
  return [...new Set(terms.filter(Boolean))].slice(0, MAX_CATEGORY_TERMS);
}

async function getOverview(projectId: string, trackerId: string) {
  const tracker = await requireTracker(projectId, trackerId);
  const link = await requireLink(projectId, trackerId);
  const token = await tokenFor(link);
  const keywords = (await LocalSeoRepository.getKeywords(trackerId))
    .slice(0, MAX_KEYWORDS)
    .map((k) => k.keyword);

  const location = await GbpClient.getLocation(token, link.locationName);
  await requireSameBusiness(projectId, tracker, location);
  const end = new Date(Date.now() - INSIGHT_LAG_DAYS * DAY_MS);
  const start = new Date(end.getTime() - (INSIGHT_DAYS - 1) * DAY_MS);
  const lastMonth = new Date(end.getFullYear(), end.getMonth() - 1, 1);
  const terms = categoryTerms(keywords, location);

  // Each part can fail on its own (a missing permission, a quota) without
  // hiding the rest.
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
  const [insights, searchKeywords, posts, candidates] = await Promise.all([
    settle("Performance", () =>
      GbpClient.getInsights(
        token,
        link.locationName,
        isoDay(start),
        isoDay(end),
      ),
    ),
    settle("Search terms", () =>
      GbpClient.getSearchKeywords(
        token,
        link.locationName,
        lastMonth.getFullYear(),
        lastMonth.getMonth() + 1,
      ),
    ),
    settle("Posts", () =>
      GbpClient.listPosts(token, link.accountName, link.locationName),
    ),
    settle("Categories", () =>
      Promise.all(
        terms.map(
          async (term): Promise<CategoryCandidate> => ({
            term,
            categories: await GbpClient.searchCategories(token, term, "IN"),
          }),
        ),
      ),
    ),
  ]);

  const topTerms = [...(searchKeywords ?? [])];
  topTerms.sort((a, b) => (b.impressions ?? 0) - (a.impressions ?? 0));
  const findings = sortFindings(
    reviewProfile({
      location,
      trackedKeywords: keywords,
      insights,
      searchKeywords: searchKeywords ?? [],
      categoryCandidates: candidates ?? [],
      lastPostAt: posts ? (posts[0]?.createdAt ?? null) : undefined,
      now: new Date(),
    }),
  );
  return {
    trackerTitle: tracker.title,
    location,
    insights,
    searchKeywords: topTerms,
    posts: posts ?? [],
    findings,
    ideas: postIdeas(location, keywords),
    warnings,
  };
}

/** The newest reviews and who has answered them. Read-only: replies go out from Google. */
async function getReviews(projectId: string, trackerId: string) {
  const tracker = await requireTracker(projectId, trackerId);
  const link = await requireLink(projectId, trackerId);
  const token = await tokenFor(link);
  await requireSameBusiness(
    projectId,
    tracker,
    await GbpClient.getLocation(token, link.locationName),
  );
  return GbpClient.listReviews(token, link.accountName, link.locationName);
}

async function createPost(input: {
  projectId: string;
  trackerId: string;
  summary: string;
  cta: GbpCtaType | null;
  url: string | null;
}) {
  const tracker = await requireTracker(input.projectId, input.trackerId);
  const link = await requireLink(input.projectId, input.trackerId);
  if (
    input.summary.trim().length === 0 ||
    input.summary.length > GBP_POST_MAX_CHARS
  )
    throw new AppError(
      "VALIDATION_ERROR",
      `A post needs 1 to ${GBP_POST_MAX_CHARS} characters.`,
    );
  if (input.cta && input.cta !== "CALL" && !input.url)
    throw new AppError("VALIDATION_ERROR", "That button needs a link.");
  const token = await tokenFor(link);
  await requireSameBusiness(
    input.projectId,
    tracker,
    await GbpClient.getLocation(token, link.locationName),
  );
  return GbpClient.createPost(token, link.accountName, link.locationName, {
    summary: input.summary.trim(),
    cta: input.cta,
    url: input.url,
  });
}

export const GbpService = {
  setExtraLocations,
  getStatus,
  getProjectStatus,
  listLocations,
  link: linkLocation,
  unlink,
  getOverview,
  getReviews,
  createPost,
};
