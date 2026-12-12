/** One Search Console row: what a page earned for one search query. Sent from
 *  the server as a plain tuple so a few thousand rows stay small on the wire. */
export type GscTuple = [
  query: string,
  page: string,
  clicks: number,
  impressions: number,
  position: number,
];

export type Row = {
  query: string;
  page: string;
  clicks: number;
  impressions: number;
  position: number;
};

export type Demand = {
  keyword: string;
  volume: number;
  difficulty: number | null;
  intent: string | null;
};

export type PlanSettings = {
  /** Words that mark a search as close to the business (a treatment, a price). */
  priorityTerms: string[];
  /** Words to leave out, usually the brand name. */
  ignoreTerms: string[];
};

export type OpportunityKind = "push" | "ctr" | "create";

export type ScoreParts = {
  fit: number;
  room: number;
  traffic: number;
  feasibility: number;
  trend: number;
};

export type Opportunity = {
  id: string;
  kind: OpportunityKind;
  query: string;
  page: string | null;
  position: number | null;
  impressions: number;
  clicks: number;
  ctr: number | null;
  volume: number | null;
  difficulty: number | null;
  priority: number;
  parts: ScoreParts;
  /** Clicks a month if the page reached the target spot. A guess from a
   *  typical click curve, not Google data. */
  estClicks: number;
  why: string;
  action: string;
};

export type ConflictPage = {
  page: string;
  clicks: number;
  impressions: number;
  position: number;
  share: number;
};

export type Conflict = {
  id: string;
  pages: ConflictPage[];
  queries: Array<{ query: string; impressions: number }>;
  queryCount: number;
  impressions: number;
  priority: number;
  advice: string;
};

export type DecayCause = "rank" | "demand" | "ctr" | "mixed";

export type Decay = {
  page: string;
  clicksNow: number;
  clicksBefore: number;
  impressionsNow: number;
  impressionsBefore: number;
  positionNow: number;
  positionBefore: number;
  changePct: number;
  cause: DecayCause;
  lostQueries: Array<{ query: string; lost: number }>;
  priority: number;
  advice: string;
};

export type PlanGroup =
  | "optimise"
  | "create"
  | "consolidate"
  | "refresh"
  | "links";

export type PlanTask = {
  id: string;
  group: PlanGroup;
  title: string;
  detail: string;
  priority: number;
  estClicks: number | null;
};
