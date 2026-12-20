import type { Basis } from "../local-seo-audit/types";
import type { CategoryCandidate } from "./review";
import type { GbpLocation, GbpMedia, GbpPost, GbpReviews } from "./types";

export type CheckId =
  | "category"
  | "reviews"
  | "replies"
  | "services"
  | "description"
  | "title"
  | "nap"
  | "posts"
  | "media"
  | "basics"
  | "keywords";

export type CitationShown = {
  directory: string;
  status: string;
  nameShown: string | null;
  addressShown: string | null;
  phoneShown: string | null;
};

/** Where the keywords came from: the ones tracked, or Google's own search terms. */
export type KeywordSet = {
  list: string[];
  source: "tracked" | "google" | "none";
};

export type ScoreInput = {
  location: GbpLocation;
  keywords: KeywordSet;
  /** Null for any part Google or the website wouldn't give us. */
  reviews: GbpReviews | null;
  posts: GbpPost[] | null;
  media: GbpMedia | null;
  /** The visible text of the website's homepage. */
  siteText: string | null;
  citations: CitationShown[];
  categoryCandidates: CategoryCandidate[];
  now: Date;
};

export type CheckAction = {
  title: string;
  steps: string[];
  basis: Basis;
};

export type ScoreCheck = {
  id: CheckId;
  label: string;
  /** Share of the total score, out of 100. */
  weight: number;
  /** 0 to 1, or null when this couldn't be read or doesn't apply. */
  points: number | null;
  /** One plain line on what was found. */
  summary: string;
  actions: CheckAction[];
};

export type ScoreAction = CheckAction & {
  checkId: CheckId;
  checkLabel: string;
  /** Points added to the 0-100 score if this is fixed. */
  gain: number;
};

export type Scorecard = {
  score: number | null;
  label: "Strong" | "Okay" | "Needs work" | "Weak" | null;
  checks: ScoreCheck[];
  /** Biggest gain first. */
  actions: ScoreAction[];
  /** Checks that couldn't be read, so they're left out of the score. */
  skipped: string[];
};
