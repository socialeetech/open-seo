import { sort } from "remeda";
import type { SitePage } from "./types";
import { kindOf } from "./quality";
import { topicWords, viewsOf, type TaskContext } from "./context";

// The jobs an SEO lead would put on a board by hand: build supporting pages
// for a pillar, add FAQs from real searches, add the right schema, add case
// studies, close topic gaps against competitors, and point the Google profile
// at a location page. Each one names the page and the exact searches.

export const INFO_QUERY =
  /^(how|what|why|best|top|guide|tips|ideas|examples|strategy|strategies)\b|best practices|checklist|template|\bvs\b/i;
export const QUESTION =
  /^(what|how|why|when|which|who|where|can|does|do|is|are|should|will)\b/i;
const MAX_PILLARS = 5;
export const MAX_SUPPORT_PER_PILLAR = 3;

export const isCase = (p: SitePage) => kindOf(p) === "case";
export const cap = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

export function covers(page: SitePage, words: string[]): boolean {
  const head =
    `${page.title} ${page.url} ${page.headings.join(" ")}`.toLowerCase();
  const hit = words.filter((w) => head.includes(w)).length;
  return words.length > 0 && hit / words.length >= 0.7;
}

/** The pages other pages should be built around: hubs, then the busiest. */
export function pillarsOf(ctx: TaskContext): SitePage[] {
  if (!ctx.site) return [];
  const candidates = ctx.site.pages.filter(
    (p) => kindOf(p) === "service" && p.role !== "home" && p.words >= 300,
  );
  return sort(
    candidates,
    (a, b) =>
      Number(b.role === "hub") - Number(a.role === "hub") ||
      viewsOf(ctx, b.url) - viewsOf(ctx, a.url),
  ).slice(0, MAX_PILLARS);
}

/** Words too common in this trade to say what a pillar is about. */
const GENERIC = new Set([
  "marketing",
  "digital",
  "agency",
  "agencies",
  "service",
  "services",
  "company",
  "companies",
  "best",
  "top",
  "india",
  "online",
  "solutions",
  "management",
]);

const BRAND_SHARE = 0.6;
const MIN_PAGES_FOR_BRAND = 10;

/** The site's own name: its address labels and any word most titles carry. */
function brandWords(ctx: TaskContext): Set<string> {
  const out = new Set<string>();
  if (!ctx.site) return out;
  for (const label of new URL(ctx.site.siteUrl).hostname.split("."))
    for (const w of topicWords(label)) out.add(w);
  // Too few pages to tell a brand word from a topic word.
  if (ctx.site.pages.length < MIN_PAGES_FOR_BRAND) return out;
  const counts = new Map<string, number>();
  for (const page of ctx.site.pages)
    for (const w of new Set(topicWords(page.title)))
      counts.set(w, (counts.get(w) ?? 0) + 1);
  for (const [w, n] of counts)
    if (n / Math.max(1, ctx.site.pages.length) >= BRAND_SHARE) out.add(w);
  return out;
}

/** The words that make a pillar itself ("d2c", "nutraceutical"). */
export function distinctiveWords(ctx: TaskContext, topic: string[]): string[] {
  const brand = brandWords(ctx);
  return topic.filter((w) => !GENERIC.has(w) && !brand.has(w));
}
