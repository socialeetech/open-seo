import { sort } from "remeda";
import type { SitePage } from "./types";
import { viewsOf, type TaskContext } from "./context";

// The jobs an SEO lead would put on a board by hand: build supporting pages
// for a pillar, add FAQs from real searches, add the right schema, add case
// studies, close topic gaps against competitors, and point the Google profile
// at a location page. Each one names the page and the exact searches.

export const INFO_QUERY =
  /^(how|what|why|best|top|guide|tips|ideas|examples|strategy|strategies)\b|best practices|checklist|template|\bvs\b/i;
export const QUESTION =
  /^(what|how|why|when|which|who|where|can|does|do|is|are|should|will)\b/i;
export const CASE_STUDY =
  /case[- ]?stud|success[- ]stor|client[- ]stor|portfolio|our[- ]work/i;
const MAX_PILLARS = 5;
export const MAX_SUPPORT_PER_PILLAR = 3;

export const isPost = (p: SitePage) => p.type === "posts";
export const isCase = (p: SitePage) => CASE_STUDY.test(`${p.url} ${p.title}`);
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
    (p) => !isPost(p) && !isCase(p) && p.role !== "home" && p.words >= 150,
  );
  return sort(
    candidates,
    (a, b) =>
      Number(b.role === "hub") - Number(a.role === "hub") ||
      viewsOf(ctx, b.url) - viewsOf(ctx, a.url),
  ).slice(0, MAX_PILLARS);
}
