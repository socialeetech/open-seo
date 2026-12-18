import { sort } from "remeda";
import {
  findGaps,
  tokens,
  type GapFunnel,
  type GapRelevance,
} from "@/shared/content-gaps/contentGaps";
import type { TaskContext } from "./context";
import type { SitePage } from "./types";

// A task list is only useful if every line is worth someone's afternoon. These
// helpers keep out searches that have nothing to do with the business, group
// near-identical searches into one job, and tell a service page from a
// calculator or a glossary entry, so the right advice goes to the right page.

export type PageKind =
  | "service"
  | "tool"
  | "glossary"
  | "article"
  | "case"
  | "legal";

const TOOL = /calculator|simulator|generator|checker|estimator|planner|tool\b/i;
const LEGAL =
  /privacy|terms|cookie|disclaimer|refund|contact|careers?|about-us|thank-you|sitemap/i;
const ARTICLE =
  /\/(insights?|blog|guides?|resources?|news|articles?)\/|\/(what-is|how-to|why)-/i;
const CASE =
  /case[- ]?stud|success[- ]stor|client[- ]stor|portfolio|our[- ]work/i;

export function kindOf(page: SitePage): PageKind {
  const where = `${page.url} ${page.title}`;
  if (CASE.test(where)) return "case";
  if (LEGAL.test(page.url)) return "legal";
  if (/\/glossary\//i.test(page.url)) return "glossary";
  if (TOOL.test(where)) return "tool";
  if (page.type === "posts" || ARTICLE.test(page.url)) return "article";
  return "service";
}

export type Verdict = {
  relevance: GapRelevance;
  funnel: GapFunnel;
  /** The page the site already has for this search, when there is one. */
  coveredBy: string | null;
  /** A place the site never mentions, so the search isn't one it serves. */
  foreignPlace: boolean;
};

const PLACE = /\b(?:in|near|at)\s+([a-z][a-z .-]{2,30})$/i;

/** Judge a batch of searches against what the site is actually about. */
export function judge(
  ctx: TaskContext,
  queries: Array<{ query: string; size: number }>,
): Map<string, Verdict> {
  const out = new Map<string, Verdict>();
  if (!ctx.site || queries.length === 0) return out;
  const pages = ctx.site.pages.map((p) => ({
    url: p.url,
    title: p.title,
    head: [
      p.title,
      new URL(p.url).pathname.replace(/[-_/]+/g, " "),
      ...p.headings,
    ].join(" "),
    text: p.text,
  }));
  const vocabulary = new Set(
    pages.flatMap((p) => tokens(`${p.head} ${p.text}`)),
  );
  for (const g of settingsTerms(ctx)) vocabulary.add(g);
  const rows = findGaps(
    queries.map((q) => ({
      keyword: q.query,
      volume: q.size,
      difficulty: null,
      intent: null,
      cpc: null,
    })),
    pages,
  );
  for (const row of rows) {
    const place = PLACE.exec(row.keyword)?.[1];
    const placeWords = place ? tokens(place) : [];
    const foreignPlace =
      placeWords.length > 0 && !placeWords.some((w) => vocabulary.has(w));
    out.set(row.keyword.toLowerCase(), {
      relevance: row.relevance,
      funnel: row.funnel,
      coveredBy: row.status === "covered" && row.page ? row.page.url : null,
      foreignPlace,
    });
  }
  return out;
}

function settingsTerms(ctx: TaskContext): string[] {
  return ctx.settings.priorityTerms.flatMap((t) => tokens(t));
}

/** Worth a task: on the business's topic, not a learner search, not for a
 *  place the business never mentions. */
export const worthWriting = (v: Verdict | undefined): boolean =>
  !!v && v.relevance === "on_topic" && !v.foreignPlace;

type Sized = { query: string; size: number };
export type Cluster<T extends Sized> = { lead: T; variants: T[] };

/**
 * Group searches that are the same job: "night lamp", "night lamp bed" and
 * "night lamp for bedroom" are one page. A search that adds a place stays on
 * its own, since each place wants its own page.
 */
export function clusterQueries<T extends Sized>(items: T[]): Cluster<T>[] {
  const ordered = sort(items, (a, b) => b.size - a.size);
  const clusters: Array<{ lead: T; words: Set<string>; variants: T[] }> = [];
  for (const item of ordered) {
    const words = new Set(tokens(item.query));
    const hasPlace = PLACE.test(item.query);
    const home = clusters.find((c) => {
      if (hasPlace || PLACE.test(c.lead.query)) return false;
      const small = words.size <= c.words.size ? words : c.words;
      const big = words.size <= c.words.size ? c.words : words;
      if (small.size === 0 || big.size - small.size > 2) return false;
      return [...small].every((w) => big.has(w));
    });
    if (home) home.variants.push(item);
    else clusters.push({ lead: item, words, variants: [] });
  }
  return clusters.map(({ lead, variants }) => ({ lead, variants }));
}
