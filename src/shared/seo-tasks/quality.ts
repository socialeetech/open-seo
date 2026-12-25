import { sort } from "remeda";
import {
  decodeEntities,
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

/** Words that don't say what a search is about. */
const FILLER = new Set([
  "best",
  "top",
  "online",
  "free",
  "app",
  "india",
  "price",
  "prices",
  "pricing",
  "cost",
  "near",
  "new",
  "buy",
  "get",
  "login",
]);

/** Other companies' names. A site that helps people sell on Amazon isn't what
 *  someone typing "amazon customer care" wants. */
const PLATFORMS = new Set([
  "amazon",
  "aws",
  "azure",
  "flipkart",
  "meesho",
  "myntra",
  "nykaa",
  "ajio",
  "blinkit",
  "zepto",
  "google",
  "facebook",
  "instagram",
  "whatsapp",
  "youtube",
  "shopify",
]);

/** What people type to use a platform, not to hire someone who works on it. */
const PLATFORM_USER_WORDS = new Set([
  "customer",
  "care",
  "service",
  "support",
  "helpline",
  "number",
  "account",
  "business",
  "mobile",
  "sale",
  "shopping",
  "order",
  "track",
  "tracking",
  "return",
  "refund",
  "coupon",
  "history",
  "download",
]);

type Vocabulary = { named: Set<string>; offer: Set<string> };

const vocabularies = new WeakMap<TaskContext, Vocabulary>();

/**
 * What the business sells, read from the titles and headings of its service
 * pages: every word they use, and the words (marketing, agency, SEO...) that
 * name the offer itself. Tools and articles don't count, since a site full of
 * calculators is not about every calculator.
 */
function vocabularyOf(ctx: TaskContext): Vocabulary {
  const cached = vocabularies.get(ctx);
  if (cached) return cached;
  const named = new Set<string>();
  const titleCounts = new Map<string, number>();
  const services = (ctx.site?.pages ?? []).filter(
    (p) => kindOf(p) === "service" && p.words >= 300,
  );
  for (const page of services) {
    for (const w of tokens(
      decodeEntities(`${page.title} ${page.headings.join(" ")}`),
    ))
      named.add(w);
    for (const w of new Set(tokens(decodeEntities(page.title))))
      titleCounts.set(w, (titleCounts.get(w) ?? 0) + 1);
  }
  for (const term of ctx.settings.priorityTerms)
    for (const w of tokens(term)) named.add(w);
  const offer = new Set(
    [...titleCounts].flatMap(([w, n]) => (n >= 2 ? [w] : [])),
  );
  const result = { named, offer };
  vocabularies.set(ctx, result);
  return result;
}

/**
 * Whether a search is one this business could be hired for. At least two of
 * its meaningful words must come from what the service pages talk about, most
 * of them, and one must name the offer. Without that a shared everyday word
 * ("amazon", "calculator") is enough to look related, and it isn't.
 */
export function fitsBusiness(ctx: TaskContext, query: string): boolean {
  const { named, offer } = vocabularyOf(ctx);
  if (named.size === 0) return true;
  const core = [...new Set(tokens(query))].filter(
    (w) => !FILLER.has(w) && !/^\d+$/.test(w),
  );
  if (core.length === 0) return false;
  if (
    core.some((w) => PLATFORMS.has(w)) &&
    !core.some(
      (w) => offer.has(w) && !PLATFORMS.has(w) && !PLATFORM_USER_WORDS.has(w),
    )
  )
    return false;
  const matched = core.filter((w) => named.has(w));
  return (
    matched.length >= Math.min(2, core.length) &&
    matched.length / core.length >= 0.67 &&
    core.some((w) => offer.has(w))
  );
}

const DEFINITION_WORDS = new Set([
  "meant",
  "mean",
  "meaning",
  "definition",
  "explained",
  "explain",
  "full",
  "form",
]);

/**
 * An article, glossary entry or page the site already has for a search: all
 * its real words appear in the page's title or address. Such a search needs
 * that page improved, not a new one.
 */
export function existingPageFor(
  ctx: TaskContext,
  query: string,
): string | null {
  const words = [...new Set(tokens(query))].filter(
    (w) => !DEFINITION_WORDS.has(w),
  );
  if (words.length === 0 || !ctx.site) return null;
  for (const page of ctx.site.pages) {
    const head = new Set(
      tokens(
        `${decodeEntities(page.title)} ${new URL(page.url).pathname.replace(/[-_/]+/g, " ")}`,
      ),
    );
    if (words.every((w) => head.has(w))) return page.url;
  }
  return null;
}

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
