// What the app keeps of a Business Profile, read from Google's APIs.

export type GbpLocation = {
  /** "locations/456" */
  name: string;
  title: string;
  address: string | null;
  primaryCategory: { id: string; name: string } | null;
  additionalCategories: Array<{ id: string; name: string }>;
  description: string | null;
  website: string | null;
  phone: string | null;
  hasHours: boolean;
  placeId: string | null;
  mapsUrl: string | null;
  /** The services listed on the profile, each with its own description. */
  services: GbpServiceItem[];
};

export type GbpServiceItem = {
  name: string;
  description: string | null;
};

/** What the profile shows in its photo and video tab. */
export type GbpMedia = {
  photos: number;
  videos: number;
  /** When the newest item went up, null when there are none. */
  latestAt: string | null;
};

export type GbpMetric =
  | "BUSINESS_IMPRESSIONS_DESKTOP_MAPS"
  | "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH"
  | "BUSINESS_IMPRESSIONS_MOBILE_MAPS"
  | "BUSINESS_IMPRESSIONS_MOBILE_SEARCH"
  | "CALL_CLICKS"
  | "WEBSITE_CLICKS"
  | "BUSINESS_DIRECTION_REQUESTS"
  | "BUSINESS_CONVERSATIONS"
  | "BUSINESS_BOOKINGS";

export type GbpDay = { date: string; value: number };

export type GbpInsights = {
  start: string;
  end: string;
  totals: Record<GbpMetric, number>;
  daily: Record<GbpMetric, GbpDay[]>;
};

export type GbpSearchKeyword = {
  keyword: string;
  /** Monthly searches that showed the profile. Below Google's floor this is null. */
  impressions: number | null;
  /** Google reports "fewer than N" for rare terms. */
  lessThan: number | null;
};

export type GbpPost = {
  name: string;
  summary: string;
  createdAt: string | null;
  state: string | null;
  searchUrl: string | null;
};

export type GbpReview = {
  id: string;
  /** 1 to 5. */
  stars: number;
  comment: string;
  createdAt: string;
  /** When the owner replied, or null when nobody has. */
  repliedAt: string | null;
  reviewer: string | null;
};

export type GbpReviews = {
  reviews: GbpReview[];
  /** Google's own figures for the whole profile, not just the page we read. */
  averageRating: number | null;
  totalReviews: number | null;
};
