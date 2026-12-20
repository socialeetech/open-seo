import { z } from "zod";
import type {
  GbpDay,
  GbpInsights,
  GbpLocation,
  GbpMedia,
  GbpMetric,
  GbpPost,
  GbpReview,
  GbpReviews,
  GbpSearchKeyword,
} from "./types";
import { newestOf } from "./text";

// Parsers for Google's Business Profile responses. Everything the wire may
// omit is optional, and what we don't read is ignored.

export const GBP_METRICS: GbpMetric[] = [
  "BUSINESS_IMPRESSIONS_DESKTOP_MAPS",
  "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH",
  "BUSINESS_IMPRESSIONS_MOBILE_MAPS",
  "BUSINESS_IMPRESSIONS_MOBILE_SEARCH",
  "CALL_CLICKS",
  "WEBSITE_CLICKS",
  "BUSINESS_DIRECTION_REQUESTS",
  "BUSINESS_CONVERSATIONS",
  "BUSINESS_BOOKINGS",
];

const category = z.object({
  name: z.string(),
  displayName: z.string().optional(),
});

const locationSchema = z.object({
  name: z.string(),
  title: z.string().optional(),
  storefrontAddress: z
    .object({
      addressLines: z.array(z.string()).optional(),
      locality: z.string().optional(),
      administrativeArea: z.string().optional(),
      postalCode: z.string().optional(),
    })
    .optional(),
  categories: z
    .object({
      primaryCategory: category.optional(),
      additionalCategories: z.array(category).optional(),
    })
    .optional(),
  profile: z.object({ description: z.string().optional() }).optional(),
  websiteUri: z.string().optional(),
  phoneNumbers: z.object({ primaryPhone: z.string().optional() }).optional(),
  regularHours: z
    .object({ periods: z.array(z.unknown()).optional() })
    .optional(),
  metadata: z
    .object({ placeId: z.string().optional(), mapsUri: z.string().optional() })
    .optional(),
  serviceItems: z
    .array(
      z.object({
        structuredServiceItem: z
          .object({
            serviceTypeId: z.string().optional(),
            description: z.string().optional(),
          })
          .optional(),
        freeFormServiceItem: z
          .object({
            label: z
              .object({
                displayName: z.string().optional(),
                description: z.string().optional(),
              })
              .optional(),
          })
          .optional(),
      }),
    )
    .optional(),
});
export const locationsResponseSchema = z.object({
  locations: z.array(locationSchema).optional(),
  nextPageToken: z.string().optional(),
});

function cat(c: z.infer<typeof category>) {
  return { id: c.name, name: c.displayName ?? c.name };
}

export function toLocation(raw: z.infer<typeof locationSchema>): GbpLocation {
  const a = raw.storefrontAddress;
  const address = a
    ? [
        ...(a.addressLines ?? []),
        a.locality,
        a.administrativeArea,
        a.postalCode,
      ]
        .filter(Boolean)
        .join(", ")
    : "";
  return {
    name: raw.name,
    title: raw.title ?? raw.name,
    address: address || null,
    primaryCategory: raw.categories?.primaryCategory
      ? cat(raw.categories.primaryCategory)
      : null,
    additionalCategories: (raw.categories?.additionalCategories ?? []).map(cat),
    description: raw.profile?.description?.trim() || null,
    website: raw.websiteUri ?? null,
    phone: raw.phoneNumbers?.primaryPhone ?? null,
    hasHours: (raw.regularHours?.periods?.length ?? 0) > 0,
    placeId: raw.metadata?.placeId ?? null,
    mapsUrl: raw.metadata?.mapsUri ?? null,
    services: (raw.serviceItems ?? []).flatMap((item) => {
      const free = item.freeFormServiceItem?.label;
      if (free?.displayName)
        return [
          { name: free.displayName, description: free.description ?? null },
        ];
      // Google's own service types have an id like "job_type_id:cleaning".
      const typed = item.structuredServiceItem;
      const id = typed?.serviceTypeId?.split(":").pop();
      if (!id) return [];
      return [
        {
          name: id.replace(/_/g, " "),
          description: typed?.description ?? null,
        },
      ];
    }),
  };
}

export const mediaResponseSchema = z.object({
  mediaItems: z
    .array(
      z.object({
        mediaFormat: z.string().optional(),
        createTime: z.string().optional(),
      }),
    )
    .optional(),
  totalMediaItemCount: z.number().optional(),
});

/** Counts the first page, which is the newest 100 items. */
export function toMedia(raw: z.infer<typeof mediaResponseSchema>): GbpMedia {
  const items = raw.mediaItems ?? [];
  const videos = items.filter((m) => m.mediaFormat === "VIDEO").length;
  const total = Math.max(raw.totalMediaItemCount ?? 0, items.length);
  const times = items.flatMap((m) => (m.createTime ? [m.createTime] : []));
  return {
    photos: Math.max(0, total - videos),
    videos,
    latestAt: newestOf(times) ?? null,
  };
}

export const accountsResponseSchema = z.object({
  accounts: z
    .array(
      z.object({
        name: z.string(),
        accountName: z.string().optional(),
        type: z.string().optional(),
      }),
    )
    .optional(),
  nextPageToken: z.string().optional(),
});

const date = z.object({ year: z.number(), month: z.number(), day: z.number() });
const seriesSchema = z.object({
  multiDailyMetricTimeSeries: z
    .array(
      z.object({
        dailyMetricTimeSeries: z
          .array(
            z.object({
              dailyMetric: z.string(),
              timeSeries: z
                .object({
                  datedValues: z
                    .array(z.object({ date, value: z.string().optional() }))
                    .optional(),
                })
                .optional(),
            }),
          )
          .optional(),
      }),
    )
    .optional(),
});
export const performanceResponseSchema = seriesSchema;

function iso(d: z.infer<typeof date>): string {
  return `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`;
}

function byMetric<T>(make: (metric: GbpMetric) => T): Record<GbpMetric, T> {
  return {
    BUSINESS_IMPRESSIONS_DESKTOP_MAPS: make(
      "BUSINESS_IMPRESSIONS_DESKTOP_MAPS",
    ),
    BUSINESS_IMPRESSIONS_DESKTOP_SEARCH: make(
      "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH",
    ),
    BUSINESS_IMPRESSIONS_MOBILE_MAPS: make("BUSINESS_IMPRESSIONS_MOBILE_MAPS"),
    BUSINESS_IMPRESSIONS_MOBILE_SEARCH: make(
      "BUSINESS_IMPRESSIONS_MOBILE_SEARCH",
    ),
    CALL_CLICKS: make("CALL_CLICKS"),
    WEBSITE_CLICKS: make("WEBSITE_CLICKS"),
    BUSINESS_DIRECTION_REQUESTS: make("BUSINESS_DIRECTION_REQUESTS"),
    BUSINESS_CONVERSATIONS: make("BUSINESS_CONVERSATIONS"),
    BUSINESS_BOOKINGS: make("BUSINESS_BOOKINGS"),
  };
}

export function toInsights(
  raw: z.infer<typeof seriesSchema>,
  start: string,
  end: string,
): GbpInsights {
  const daily = byMetric((): GbpDay[] => []);
  for (const group of raw.multiDailyMetricTimeSeries ?? []) {
    for (const series of group.dailyMetricTimeSeries ?? []) {
      const metric = GBP_METRICS.find((m) => m === series.dailyMetric);
      if (!metric) continue;
      daily[metric] = (series.timeSeries?.datedValues ?? []).map((v) => ({
        date: iso(v.date),
        // Google leaves the value out on days with zero.
        value: Number(v.value ?? 0),
      }));
    }
  }
  const totals = byMetric((m) => daily[m].reduce((s, d) => s + d.value, 0));
  return { start, end, totals, daily };
}

export const keywordsResponseSchema = z.object({
  searchKeywordsCounts: z
    .array(
      z.object({
        searchKeyword: z.string(),
        insightsValue: z
          .object({
            value: z.string().optional(),
            threshold: z.string().optional(),
          })
          .optional(),
      }),
    )
    .optional(),
  nextPageToken: z.string().optional(),
});

export function toKeywords(
  raw: z.infer<typeof keywordsResponseSchema>,
): GbpSearchKeyword[] {
  return (raw.searchKeywordsCounts ?? []).map((k) => {
    const value = k.insightsValue?.value;
    const threshold = k.insightsValue?.threshold;
    return {
      keyword: k.searchKeyword,
      impressions: value !== undefined ? Number(value) : null,
      lessThan: threshold !== undefined ? Number(threshold) : null,
    };
  });
}

export const categoriesResponseSchema = z.object({
  categories: z.array(category).optional(),
});

export const postsResponseSchema = z.object({
  localPosts: z
    .array(
      z.object({
        name: z.string(),
        summary: z.string().optional(),
        createTime: z.string().optional(),
        state: z.string().optional(),
        searchUrl: z.string().optional(),
      }),
    )
    .optional(),
});

export function toPosts(raw: z.infer<typeof postsResponseSchema>): GbpPost[] {
  return (raw.localPosts ?? []).map((p) => ({
    name: p.name,
    summary: p.summary ?? "",
    createdAt: p.createTime ?? null,
    state: p.state ?? null,
    searchUrl: p.searchUrl ?? null,
  }));
}

const STARS: Record<string, number> = {
  ONE: 1,
  TWO: 2,
  THREE: 3,
  FOUR: 4,
  FIVE: 5,
};

export const reviewsResponseSchema = z.object({
  reviews: z
    .array(
      z.object({
        reviewId: z.string().optional(),
        name: z.string().optional(),
        reviewer: z.object({ displayName: z.string().optional() }).optional(),
        starRating: z.string().optional(),
        comment: z.string().optional(),
        createTime: z.string().optional(),
        reviewReply: z
          .object({
            comment: z.string().optional(),
            updateTime: z.string().optional(),
          })
          .optional(),
      }),
    )
    .optional(),
  averageRating: z.number().optional(),
  totalReviewCount: z.number().optional(),
  nextPageToken: z.string().optional(),
});

/** Google sends a translation note inside the comment when it translated it. */
function ownWords(comment: string): string {
  const original = comment.split("(Original)")[1];
  return (original ?? comment).trim();
}

export function toReviews(
  raw: z.infer<typeof reviewsResponseSchema>,
): GbpReviews {
  const reviews: GbpReview[] = [];
  for (const r of raw.reviews ?? []) {
    const id = r.reviewId ?? r.name;
    const stars = r.starRating ? STARS[r.starRating] : undefined;
    // A review with no id, rating or date can't be counted or answered.
    if (!id || !stars || !r.createTime) continue;
    reviews.push({
      id,
      stars,
      comment: ownWords(r.comment ?? ""),
      createdAt: r.createTime,
      repliedAt: r.reviewReply
        ? (r.reviewReply.updateTime ?? r.createTime)
        : null,
      reviewer: r.reviewer?.displayName ?? null,
    });
  }
  return {
    reviews,
    averageRating: raw.averageRating ?? null,
    totalReviews: raw.totalReviewCount ?? null,
  };
}
