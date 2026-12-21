import type { Basis } from "../local-seo-audit/types";

// A 0-100 score for one page, built only from numbers OpenSEO already keeps
// (the WordPress snapshot, daily Search Console and Analytics history, and the
// last PageSpeed run), so scoring a page costs no credits and no outside calls.

export type PageCheckGroup =
  | "Can be found"
  | "On the page"
  | "Links and trust"
  | "Freshness"
  | "Search results"
  | "Experience"
  | "Engagement";

export type PageCheckId =
  | "indexable"
  | "canonical"
  | "seen_in_search"
  | "title"
  | "description"
  | "h1"
  | "structure"
  | "depth"
  | "image_alt"
  | "internal_links"
  | "byline"
  | "fresh"
  | "ctr"
  | "momentum"
  | "speed"
  | "field_vitals"
  | "engagement";

/** The parts of the WordPress snapshot's page details the score reads. */
export type PageScoreDetails = {
  canonical: string | null;
  robots: string | null;
  schemaTypes: string[];
  publishedAt: string | null;
  headings: Array<{ level: number; text: string }>;
  imageCount: number;
  imagesMissingAlt: number;
  internalLinks: number;
};

export type PageScoreInput = {
  url: string;
  /** WordPress's type ("posts", "pages", "product"), or null for a page we only know from Search Console. */
  wpType: string | null;
  title: string | null;
  metaTitle: string | null;
  metaDescription: string | null;
  wordCount: number | null;
  modifiedAt: string | null;
  details: PageScoreDetails | null;
  /** Last 28 days against the 28 before; null when no Search Console history is stored. */
  search: {
    impressions: number;
    clicks: number;
    position: number | null;
    previousImpressions: number;
  } | null;
  /** Null when no Analytics history is stored, or it has no events at all. */
  analytics: { sessions: number; engagedSessions: number } | null;
  /** The newest mobile PageSpeed run for this page, if one exists. */
  speed: {
    score: number | null;
    fieldLcpMs: number | null;
    fieldInpMs: number | null;
    fieldClsMilli: number | null;
  } | null;
  now: Date;
};

export type PageCheckAction = {
  title: string;
  steps: string[];
  basis: Basis;
};

export type PageScoreCheck = {
  id: PageCheckId;
  label: string;
  group: PageCheckGroup;
  /** Share of the total score, out of 100. */
  weight: number;
  /** 0 to 1, or null when this couldn't be read or doesn't apply. */
  points: number | null;
  /** One plain line on what was found. */
  summary: string;
  /** "google": Google says so. "practice": common practice. "data": this page's own numbers. */
  basis: Basis;
  actions: PageCheckAction[];
};

export type PageScoreAction = PageCheckAction & {
  checkId: PageCheckId;
  checkLabel: string;
  /** Points added to the 0-100 score if this is fixed. */
  gain: number;
};

export type PageScorecard = {
  score: number | null;
  label: "Strong" | "Okay" | "Needs work" | "Weak" | null;
  checks: PageScoreCheck[];
  /** Biggest gain first. */
  actions: PageScoreAction[];
  /** One line on what to do first, from where the page sits in search. */
  focus: string | null;
  /** Checks that couldn't be read, so they're left out of the score. */
  skipped: string[];
};

export function makeCheck(
  base: Omit<PageScoreCheck, "actions" | "summary"> & {
    summary: string;
    actions?: PageCheckAction[];
  },
): PageScoreCheck {
  return { ...base, actions: base.actions ?? [] };
}

export const clamp01 = (value: number): number =>
  Math.min(1, Math.max(0, value));
