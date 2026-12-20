import type { z } from "zod";
import { AppError } from "@/server/lib/errors";
import {
  accountsResponseSchema,
  categoriesResponseSchema,
  keywordsResponseSchema,
  locationsResponseSchema,
  mediaResponseSchema,
  performanceResponseSchema,
  postsResponseSchema,
  reviewsResponseSchema,
  toInsights,
  toKeywords,
  toLocation,
  toMedia,
  toPosts,
  toReviews,
  GBP_METRICS,
} from "@/shared/gbp/parse";
import type { GbpCtaType } from "@/shared/gbp";
import type { GbpReview } from "@/shared/gbp/types";

// Thin client for the Business Profile APIs. Each product has its own host.
// Google doesn't open them to every Cloud project: access is requested, and
// until it is granted every call answers with a quota of zero.

const ACCOUNTS = "https://mybusinessaccountmanagement.googleapis.com/v1";
const INFO = "https://mybusinessbusinessinformation.googleapis.com/v1";
const PERFORMANCE = "https://businessprofileperformance.googleapis.com/v1";
const LEGACY = "https://mybusiness.googleapis.com/v4";
const TIMEOUT_MS = 20_000;
const LOCATION_FIELDS =
  "name,title,storefrontAddress,categories,profile,websiteUri,phoneNumbers,regularHours,metadata,serviceItems";
const MAX_LOCATION_PAGES = 5;
const MAX_ACCOUNT_PAGES = 10;
const MAX_REVIEW_PAGES = 4;

function accessMessage(status: number, body: string): string | null {
  if (
    status === 403 &&
    /SERVICE_DISABLED|has not been used|is disabled/i.test(body)
  ) {
    return "The Business Profile APIs aren't switched on for your Google Cloud project. Enable them in the Cloud console, then try again.";
  }
  if (
    status === 429 ||
    (status === 403 && /quota|PERMISSION_DENIED/i.test(body))
  ) {
    return "Google hasn't given this Cloud project access to the Business Profile APIs yet (or the quota is used up). New projects start with a quota of zero until the access request is approved.";
  }
  return null;
}

async function request<T extends z.ZodType>(
  token: string,
  url: string,
  schema: T,
  init: RequestInit = {},
): Promise<z.infer<T>> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: {
        authorization: `Bearer ${token}`,
        ...(init.body ? { "content-type": "application/json" } : {}),
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new AppError(
      "UPSTREAM_UNAVAILABLE",
      "Couldn't reach Google Business Profile.",
    );
  }
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    if (response.status === 401) {
      throw new AppError(
        "UPSTREAM_UNAVAILABLE",
        "Google rejected the connection. Disconnect and connect Business Profile again.",
      );
    }
    throw new AppError(
      response.status === 429 ? "RATE_LIMITED" : "UPSTREAM_UNAVAILABLE",
      accessMessage(response.status, body) ??
        `Google Business Profile answered with ${response.status}.`,
    );
  }
  return schema.parse(await response.json());
}

function ymd(date: string, prefix: string): string[] {
  const [y, m, d] = date.split("-").map(Number);
  return [`${prefix}.year=${y}`, `${prefix}.month=${m}`, `${prefix}.day=${d}`];
}

export const GbpClient = {
  async listAccounts(token: string) {
    // Agencies see every client's account separately, and Google hands them
    // out 20 at a time, so one page quietly hides most of them.
    const out: Array<{ name: string; label: string }> = [];
    let pageToken: string | undefined;
    for (let page = 0; page < MAX_ACCOUNT_PAGES; page++) {
      const params = new URLSearchParams({ pageSize: "20" });
      if (pageToken) params.set("pageToken", pageToken);
      const data = await request(
        token,
        `${ACCOUNTS}/accounts?${params}`,
        accountsResponseSchema,
      );
      out.push(
        ...(data.accounts ?? []).map((a) => ({
          name: a.name,
          label: a.accountName ?? a.name,
        })),
      );
      pageToken = data.nextPageToken;
      if (!pageToken) break;
    }
    return out;
  },

  async listLocations(token: string, accountName: string) {
    const out = [];
    let pageToken: string | undefined;
    for (let page = 0; page < MAX_LOCATION_PAGES; page++) {
      const params = new URLSearchParams({
        readMask: LOCATION_FIELDS,
        pageSize: "100",
      });
      if (pageToken) params.set("pageToken", pageToken);
      const data = await request(
        token,
        `${INFO}/${accountName}/locations?${params}`,
        locationsResponseSchema,
      );
      out.push(...(data.locations ?? []).map(toLocation));
      pageToken = data.nextPageToken;
      if (!pageToken) break;
    }
    return out;
  },

  async getLocation(token: string, locationName: string) {
    const params = new URLSearchParams({ readMask: LOCATION_FIELDS });
    const raw = await request(
      token,
      `${INFO}/${locationName}?${params}`,
      locationsResponseSchema.shape.locations.unwrap().element,
    );
    return toLocation(raw);
  },

  async getInsights(
    token: string,
    locationName: string,
    start: string,
    end: string,
  ) {
    const query = [
      ...GBP_METRICS.map((m) => `dailyMetrics=${m}`),
      ...ymd(start, "dailyRange.startDate"),
      ...ymd(end, "dailyRange.endDate"),
    ].join("&");
    const raw = await request(
      token,
      `${PERFORMANCE}/${locationName}:fetchMultiDailyMetricsTimeSeries?${query}`,
      performanceResponseSchema,
    );
    return toInsights(raw, start, end);
  },

  async getSearchKeywords(
    token: string,
    locationName: string,
    year: number,
    month: number,
  ) {
    const query = [
      `monthlyRange.startMonth.year=${year}`,
      `monthlyRange.startMonth.month=${month}`,
      `monthlyRange.endMonth.year=${year}`,
      `monthlyRange.endMonth.month=${month}`,
      "pageSize=50",
    ].join("&");
    const raw = await request(
      token,
      `${PERFORMANCE}/${locationName}/searchkeywords/impressions/monthly?${query}`,
      keywordsResponseSchema,
    );
    return toKeywords(raw);
  },

  async searchCategories(token: string, term: string, region: string) {
    const params = new URLSearchParams({
      regionCode: region,
      languageCode: "en",
      filter: `displayName=${term}`,
      view: "BASIC",
      pageSize: "10",
    });
    const raw = await request(
      token,
      `${INFO}/categories?${params}`,
      categoriesResponseSchema,
    );
    return (raw.categories ?? []).map((c) => ({
      id: c.name,
      name: c.displayName ?? c.name,
    }));
  },

  async listPosts(token: string, accountName: string, locationName: string) {
    const raw = await request(
      token,
      `${LEGACY}/${accountName}/${locationName}/localPosts?pageSize=10`,
      postsResponseSchema,
    );
    return toPosts(raw);
  },

  /** The photo and video counts, and when the newest one went up. */
  async listMedia(token: string, accountName: string, locationName: string) {
    const raw = await request(
      token,
      `${LEGACY}/${accountName}/${locationName}/media?pageSize=100`,
      mediaResponseSchema,
    );
    return toMedia(raw);
  },

  /** The newest reviews, up to about 200, with Google's own average and total. */
  async listReviews(token: string, accountName: string, locationName: string) {
    const reviews: GbpReview[] = [];
    let averageRating: number | null = null;
    let totalReviews: number | null = null;
    let pageToken: string | undefined;
    for (let page = 0; page < MAX_REVIEW_PAGES; page++) {
      const params = new URLSearchParams({
        pageSize: "50",
        orderBy: "updateTime desc",
      });
      if (pageToken) params.set("pageToken", pageToken);
      const raw = await request(
        token,
        `${LEGACY}/${accountName}/${locationName}/reviews?${params}`,
        reviewsResponseSchema,
      );
      const parsed = toReviews(raw);
      reviews.push(...parsed.reviews);
      averageRating = parsed.averageRating ?? averageRating;
      totalReviews = parsed.totalReviews ?? totalReviews;
      pageToken = raw.nextPageToken;
      if (!pageToken) break;
    }
    return { reviews, averageRating, totalReviews };
  },

  async createPost(
    token: string,
    accountName: string,
    locationName: string,
    post: { summary: string; cta: GbpCtaType | null; url: string | null },
  ) {
    const body = {
      languageCode: "en",
      topicType: "STANDARD",
      summary: post.summary,
      ...(post.cta
        ? {
            callToAction: {
              actionType: post.cta,
              ...(post.cta !== "CALL" && post.url ? { url: post.url } : {}),
            },
          }
        : {}),
    };
    const raw = await request(
      token,
      `${LEGACY}/${accountName}/${locationName}/localPosts`,
      postsResponseSchema.shape.localPosts.unwrap().element,
      { method: "POST", body: JSON.stringify(body) },
    );
    return toPosts({ localPosts: [raw] })[0];
  },
};
