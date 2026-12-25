export const TASK_CATEGORIES = [
  "links",
  "content",
  "onpage",
  "technical",
  "local",
] as const;
export type TaskCategory = (typeof TASK_CATEGORIES)[number];
export type TaskStatus = "open" | "doing" | "done" | "dismissed";
/** Where a person's answer to a proposed change stands. */
export const TASK_APPROVALS = ["requested", "approved", "declined"] as const;
export type TaskApproval = (typeof TASK_APPROVALS)[number];
/** Where the evidence came from. Only a source that was read in full can
 *  declare one of its tasks fixed. */
export const TASK_SOURCES = [
  "gsc",
  "site",
  "audit",
  "local",
  "gbp",
  "web",
  "reviews",
  "setup",
  "organic",
  "ga4",
  "watch",
  "agent",
  "manual",
] as const;
export type TaskSource = (typeof TASK_SOURCES)[number];

export const CATEGORY_LABEL: Record<TaskCategory, string> = {
  links: "Internal links",
  content: "Content to add",
  onpage: "On-page changes",
  technical: "Technical fixes",
  local: "Local SEO",
};
export const CATEGORIES: TaskCategory[] = [...TASK_CATEGORIES];

/** A job the analysis found. Saved by key, so the same finding on the next
 *  refresh updates the task instead of creating another. */
export type TaskDraft = {
  key: string;
  category: TaskCategory;
  type: string;
  source: TaskSource;
  title: string;
  detail: string;
  steps: string[];
  evidence: string[];
  /** What should move once it's done, and how we'll know. */
  expect: string;
  url: string | null;
  query: string | null;
  priority: number;
  estClicks: number | null;
  /** Keys of other tasks this one folds in. They count as still detected. */
  covers?: string[];
};

// What the site read returns (see SiteScanService.getSiteInputs).
export type SitePage = {
  url: string;
  title: string;
  type: string;
  words: number;
  metaTitle: string | null;
  metaDescription: string | null;
  h1: number;
  h2: number;
  headings: string[];
  robots: string | null;
  canonical: string | null;
  schemaTypes: string[];
  imageCount: number;
  imagesMissingAlt: number;
  questionHeadings: number;
  /** The opening of the body, enough to match topics against. */
  text: string;
  inbound: number;
  outbound: number;
  role: string;
  /** When WordPress says the page was last edited. */
  modifiedAt?: string | null;
};

export type SiteLevel = {
  robotsFound: boolean;
  crawlers: Array<{
    agent: string;
    owner: string;
    use: string;
    access: "allowed" | "partly" | "blocked";
  }>;
  sitemaps: string[];
  sitemapReachable: boolean;
  indexnow: string;
};

export type SiteInputs = {
  siteUrl: string;
  capped: boolean;
  pages: SitePage[];
  edges: Array<{ from: string; to: string }>;
  site: SiteLevel;
};

export type AuditInputs = {
  completedAt: string | null;
  issues: Array<{
    type: string;
    severity: "critical" | "warning" | "info";
    url: string;
    detail: string | null;
  }>;
  speed: Array<{
    url: string;
    strategy: "mobile" | "desktop";
    performance: number | null;
    lcpMs: number | null;
    cls: number | null;
    inpMs: number | null;
  }>;
};

/** A saved task as the screens see it. */
export type StoredTask = {
  id: string;
  key: string;
  category: TaskCategory;
  type: string;
  source: TaskSource;
  title: string;
  detail: string;
  steps: string[];
  evidence: string[];
  expect: string;
  url: string | null;
  query: string | null;
  priority: number;
  estClicks: number | null;
  status: TaskStatus;
  autoResolved: boolean;
  baseline: TaskBaseline | null;
  assignee: string | null;
  /** YYYY-MM-DD. */
  dueDate: string | null;
  /** The change someone wants to make, for a person to approve. */
  proposal: string | null;
  approval: TaskApproval | null;
  /** The unpublished page to review before it goes live. */
  draftUrl: string | null;
  createdAt: string;
  doneAt: string | null;
};

/** The page's numbers on the day the task was marked done. */
export type TaskBaseline = {
  clicks: number;
  impressions: number;
  position: number;
  start: string;
  end: string;
  /** Local tasks are judged on the map score instead of clicks. */
  local?: LocalBaseline;
};

export type LocalBaseline = {
  trackerId: string;
  /** The keyword the task was about, or null for the whole location. */
  keyword: string | null;
  /** Visibility score (0-100) on the day it was marked done. */
  score: number;
  top3Share: number;
  at: string;
};
