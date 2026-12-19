import { totalsByPage } from "@/shared/seo-plan/aggregate";
import { logScale, pathOf, wordsOf } from "@/shared/seo-plan/ctr";
import type {
  Conflict,
  Decay,
  Demand,
  Opportunity,
  PlanSettings,
  Row,
} from "@/shared/seo-plan/types";
import { decodeEntities } from "@/shared/content-gaps/contentGaps";
import { pageKey } from "@/shared/page-key";
import type { AuditInputs, SiteInputs } from "./types";

export type GbpPoint = {
  name: string;
  title: string;
  website: string | null;
  /** Lower-case place names from the profile's address, most local first. */
  places: string[];
};

export type AiKeyword = {
  keyword: string;
  position: number | null;
  url: string | null;
};

export type SpeedPoint = {
  url: string;
  score: number | null;
  lcpMs: number | null;
  rating: "needs_work" | "poor";
  opportunities: Array<{ title: string; savingsMs: number }>;
};

/** What Analytics says about one page over the last 28 days. */
export type PageEngagement = {
  views: number;
  avgSeconds: number | null;
  keyEvents: number;
  /** Search visits that landed here. */
  sessions?: number;
  /** Share of those visits that stayed or did something (1 minus bounce). */
  engagementRate?: number | null;
  /** Share of page views that reached the bottom. null if not recorded. */
  scrollRate?: number | null;
};

/** Everything the generators read, with the lookups they all need. */
export type TaskContext = {
  rows: Row[];
  opportunities: Opportunity[];
  conflicts: Conflict[];
  decay: Decay[];
  demand: Demand[];
  settings: PlanSettings;
  site: SiteInputs | null;
  audit: AuditInputs | null;
  hasGsc: boolean;
  /** Views per page, by page key. */
  views: Map<string, number>;
  maxViews: number;
  /** Average engaged seconds per page (Analytics), by page key. */
  engagement: Map<string, PageEngagement>;
  /** Tracked searches where Google shows an AI answer, with where we rank. */
  aiKeywords: AiKeyword[];
  /** Pages whose latest mobile speed check was poor or needs work. */
  speed: SpeedPoint[];
  /** Titles of competitor pages in the top 10 of tracked keywords. */
  competitorTitles: Array<{ domain: string; title: string }>;
  /** Linked Google Business Profiles and where they send people. */
  gbp: GbpPoint[];
  /** The search that brings a page the most views. */
  topQuery: Map<
    string,
    { query: string; impressions: number; position: number }
  >;
};

export function buildContext(input: {
  rows: Row[];
  opportunities: Opportunity[];
  conflicts: Conflict[];
  decay: Decay[];
  demand: Demand[];
  settings: PlanSettings;
  site: SiteInputs | null;
  audit: AuditInputs | null;
  hasGsc: boolean;
  engagement?: TaskContext["engagement"];
  competitorTitles?: TaskContext["competitorTitles"];
  gbp?: GbpPoint[];
  aiKeywords?: AiKeyword[];
  speed?: SpeedPoint[];
}): TaskContext {
  const views = new Map<string, number>();
  for (const total of totalsByPage(input.rows).values()) {
    const key = pageKey(total.page);
    if (key) views.set(key, (views.get(key) ?? 0) + total.impressions);
  }
  const topQuery: TaskContext["topQuery"] = new Map();
  for (const row of input.rows) {
    const key = pageKey(row.page);
    if (!key) continue;
    const best = topQuery.get(key);
    if (!best || row.impressions > best.impressions) {
      topQuery.set(key, {
        query: row.query,
        impressions: row.impressions,
        position: row.position,
      });
    }
  }
  return {
    ...input,
    engagement: input.engagement ?? new Map<string, PageEngagement>(),
    competitorTitles: input.competitorTitles ?? [],
    aiKeywords: input.aiKeywords ?? [],
    speed: input.speed ?? [],
    gbp: input.gbp ?? [],
    views,
    maxViews: Math.max(1, ...views.values()),
    topQuery,
  };
}

export function viewsOf(ctx: TaskContext, url: string): number {
  const key = pageKey(url);
  return key ? (ctx.views.get(key) ?? 0) : 0;
}

/** A base score for the kind of problem, lifted when the page gets traffic. */
export function scoreFor(ctx: TaskContext, base: number, url: string | null) {
  const lift =
    url && ctx.hasGsc ? 0.25 * logScale(viewsOf(ctx, url), ctx.maxViews) : 0;
  return Math.round(Math.min(100, base * 0.8 + lift));
}

const STOP = new Set([
  "the",
  "a",
  "an",
  "in",
  "of",
  "for",
  "to",
  "and",
  "or",
  "is",
  "are",
  "what",
  "how",
  "best",
  "near",
  "me",
]);

export function topicWords(text: string): string[] {
  return wordsOf(decodeEntities(text)).filter(
    (w) => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w),
  );
}

export { pathOf };
