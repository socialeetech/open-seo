import { sort } from "remeda";
import { pageKey } from "@/shared/page-key";
import { pathOf, scoreFor, topicWords, type TaskContext } from "./context";
import { kindOf } from "./quality";
import type { SitePage, TaskDraft } from "./types";

// Pages that are getting visits but not doing their job: people leave fast,
// stop reading early, or arrived for a search the page barely talks about.
// One job per page, with every reason that applies, so the writer opens the
// page once.

const MAX_PAGES = 8;
const MIN_VIEWS = 100;
const MIN_SESSIONS = 50;
const MIN_IMPRESSIONS = 100;
const LOW_ENGAGEMENT = 0.4;
const LOW_SCROLL = 0.2;
const SHORT_VISIT_SECONDS = 15;
const LONG_PAGE_WORDS = 500;
const MIN_QUERY_COVER = 0.5;

const stem = (w: string) => w.replace(/(ies|es|s)$/, "");

function medianSeconds(ctx: TaskContext): number | null {
  const values = [...ctx.engagement.values()]
    .filter((e) => e.views >= MIN_VIEWS && e.avgSeconds !== null)
    .map((e) => e.avgSeconds ?? 0);
  const sorted = sort(values, (a, b) => a - b);
  return sorted.length >= 5
    ? (sorted[Math.floor(sorted.length / 2)] ?? null)
    : null;
}

/** Share of a search's real words that the page's title, headings or opening
 *  text uses. Low means the page and the search are about different things. */
export function queryCoverage(page: SitePage, query: string): number | null {
  const words = [...new Set(topicWords(query).map(stem))];
  if (words.length === 0) return null;
  const have = new Set(
    topicWords(
      `${page.title} ${page.metaTitle ?? ""} ${page.headings.join(" ")} ${page.text}`,
    ).map(stem),
  );
  return words.filter((w) => have.has(w)).length / words.length;
}

type Reason = { text: string; steps: string[]; evidence: string };

function reasonsFor(
  ctx: TaskContext,
  page: SitePage,
  median: number | null,
): Reason[] {
  const e = ctx.engagement.get(pageKey(page.url) ?? "");
  const out: Reason[] = [];
  if (
    e &&
    e.sessions !== undefined &&
    e.sessions >= MIN_SESSIONS &&
    typeof e.engagementRate === "number" &&
    e.engagementRate < LOW_ENGAGEMENT
  ) {
    const left = Math.round((1 - e.engagementRate) * 100);
    out.push({
      text: "most search visitors leave straight away",
      evidence: `${left}% of ${e.sessions.toLocaleString()} search visits left without staying or doing anything (engagement rate ${Math.round(e.engagementRate * 100)}%).`,
      steps: [
        "Read the first screen as a stranger from Google would. Does the heading and first paragraph answer what they searched for, in plain words?",
        "Move the answer or the main offer above the fold and cut any intro that talks about the company first.",
      ],
    });
  }
  if (
    e &&
    e.views >= MIN_VIEWS &&
    e.avgSeconds !== null &&
    e.avgSeconds < SHORT_VISIT_SECONDS &&
    page.words >= LONG_PAGE_WORDS / 2 &&
    (median === null || e.avgSeconds < median * 0.6)
  ) {
    out.push({
      text: "people spend only seconds on it",
      evidence: `Average time on the page ${Math.round(e.avgSeconds)}s over ${e.views.toLocaleString()} views${median !== null ? ` (the site's typical page: ${Math.round(median)}s)` : ""}.`,
      steps: [
        "Break the page into short sections with clear sub-headings, a proof point or example near the top, and one obvious next step.",
        "Check it on a phone: heavy sliders, pop-ups or slow images are the usual reasons people give up.",
      ],
    });
  }
  if (
    e &&
    e.views >= MIN_VIEWS &&
    typeof e.scrollRate === "number" &&
    e.scrollRate < LOW_SCROLL &&
    page.words >= LONG_PAGE_WORDS
  ) {
    out.push({
      text: "hardly anyone scrolls to the bottom",
      evidence: `Only ${Math.round(e.scrollRate * 100)}% of views scroll 90% of the page, and the page runs ${page.words.toLocaleString()} words.`,
      steps: [
        "Move the strongest section (proof, pricing, the answer) higher, and cut or fold away the part nobody reaches.",
        "Add a table of contents or jump links if it is a long guide, and put the call to action where people actually stop reading.",
      ],
    });
  }
  const top = ctx.topQuery.get(pageKey(page.url) ?? "");
  if (top && top.impressions >= MIN_IMPRESSIONS && top.position <= 30) {
    const cover = queryCoverage(page, top.query);
    if (cover !== null && cover < MIN_QUERY_COVER) {
      out.push({
        text: `it shows for "${top.query}" but barely covers it`,
        evidence: `Its biggest search is "${top.query}" (${top.impressions.toLocaleString()} views, spot ${top.position.toFixed(1)}), yet the title, headings and opening text use only ${Math.round(cover * 100)}% of those words.`,
        steps: [
          `Decide: is "${top.query}" a search this page should answer? If yes, rewrite the title, main heading and first paragraph around it and add a section that answers it directly.`,
          `If not, stop pointing that search here: remove the loose wording that attracts it, and write or improve a separate page for "${top.query}".`,
        ],
      });
    }
  }
  return out;
}

export function revampTasks(ctx: TaskContext): TaskDraft[] {
  if (!ctx.site) return [];
  const median = medianSeconds(ctx);
  const found = ctx.site.pages
    .filter((p) => ["service", "tool", "article"].includes(kindOf(p)))
    .map((page) => ({ page, reasons: reasonsFor(ctx, page, median) }))
    .filter((x) => x.reasons.length > 0);
  const views = (p: SitePage) =>
    ctx.engagement.get(pageKey(p.url) ?? "")?.views ?? 0;
  return sort(
    found,
    (a, b) =>
      b.reasons.length - a.reasons.length || views(b.page) - views(a.page),
  )
    .slice(0, MAX_PAGES)
    .map(({ page, reasons }) => {
      const usesAnalytics = reasons.some((r) => !r.text.startsWith("it shows"));
      return {
        key: `content:revamp:${pageKey(page.url) ?? page.url}`,
        category: "content",
        type: "page_revamp",
        source: usesAnalytics ? "ga4" : "gsc",
        title: `Rework ${pathOf(page.url)}: ${reasons.map((r) => r.text).join(" and ")}`,
        detail:
          "The visits are already coming. This page just isn't giving them what they came for, so it is usually quicker to fix than writing something new.",
        steps: [
          ...reasons.flatMap((r) => r.steps),
          "Publish the change, then compare engagement and clicks for this page after 4 weeks.",
        ],
        evidence: reasons.map((r) => r.evidence),
        expect:
          "A higher share of visitors who stay, longer time on the page and more clicks for the search it targets. Compare four weeks before and after.",
        url: page.url,
        query: ctx.topQuery.get(pageKey(page.url) ?? "")?.query ?? null,
        priority: scoreFor(ctx, 52 + reasons.length * 6, page.url),
        estClicks: null,
      } satisfies TaskDraft;
    });
}
