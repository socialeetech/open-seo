// Shapes shared by the local audit's rank analysis, findings and site checks.

export type AuditPoint = {
  id: string;
  row: number;
  col: number;
  status: string;
  rank: number | null;
  resultsCount: number | null;
};

export type AuditResult = {
  pointId: string;
  id: string;
  title: string;
  cid: string | null;
  placeId: string | null;
  address: string | null;
  rating: number | null;
  reviews: number | null;
  rank: number;
};

export type AuditScan = {
  keyword: string;
  points: AuditPoint[];
  results: AuditResult[];
};

export type AuditTracker = {
  title: string;
  cid: string | null;
  placeId: string | null;
  gridSize: number;
};

export type Basis = "google" | "practice" | "data";
export type Severity = "high" | "medium" | "low";

export type Finding = {
  id: string;
  severity: Severity;
  basis: Basis;
  keyword: string | null;
  title: string;
  evidence: string;
  steps: string[];
};

export type Rival = {
  title: string;
  address: string | null;
  /** Grid points where it is in the top 3. */
  top3Points: number;
  points: number;
  avgRank: number;
  rating: number | null;
  reviews: number | null;
};

export type KeywordAudit = {
  keyword: string;
  done: number;
  found: number;
  top3: number;
  avgRank: number | null;
  centerRank: number | null;
  centerListings: number | null;
  rings: Array<{ ring: number; found: number; total: number }>;
  own: { rating: number | null; reviews: number | null } | null;
  rivals: Rival[];
};

export type LocalAudit = {
  keywords: KeywordAudit[];
  findings: Finding[];
};
