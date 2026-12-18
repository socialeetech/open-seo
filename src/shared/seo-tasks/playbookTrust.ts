import { sort } from "remeda";
import { pageKey } from "@/shared/page-key";
import {
  pathOf,
  scoreFor,
  topicWords,
  viewsOf,
  type TaskContext,
} from "./context";
import { distinctiveWords, pillarsOf } from "./playbookShared";
import { kindOf } from "./quality";
import type { SitePage, TaskDraft } from "./types";

// Jobs that build the site's standing: supporting pages that link both ways to
// their pillar, busy pages that have gone stale, and showing who is behind the
// writing.

const STALE_DAYS = 180;
const DAY_MS = 86_400_000;
const MIN_VIEWS = 100;
const LIST = 8;

function clusterLinkTasks(ctx: TaskContext): TaskDraft[] {
  if (!ctx.site) return [];
  const edges = new Set(
    ctx.site.edges.map((e) => `${pageKey(e.from)}>${pageKey(e.to)}`),
  );
  const links = (from: string, to: string) =>
    edges.has(`${pageKey(from)}>${pageKey(to)}`);
  const out: TaskDraft[] = [];
  for (const pillar of pillarsOf(ctx)) {
    const words = distinctiveWords(ctx, topicWords(pillar.title));
    if (words.length === 0) continue;
    const related = ctx.site.pages.filter((p) => {
      if (
        p.url === pillar.url ||
        !["article", "tool", "glossary", "case"].includes(kindOf(p))
      )
        return false;
      const text = `${p.title} ${p.url}`.toLowerCase().replace(/[-_/]+/g, " ");
      return words.some((w) => text.includes(w));
    });
    const toPillar = related.filter((p) => !links(p.url, pillar.url));
    const fromPillar = related.filter((p) => !links(pillar.url, p.url));
    if (toPillar.length < 2 && fromPillar.length < 3) continue;
    // A word nearly every page carries doesn't describe a cluster.
    if (related.length > Math.max(40, ctx.site.pages.length * 0.4)) continue;
    const list = (pages: SitePage[]) =>
      pages
        .slice(0, LIST)
        .map((p) => pathOf(p.url))
        .join(", ");
    out.push({
      key: `links:cluster:${pageKey(pillar.url) ?? pillar.url}`,
      category: "links",
      type: "cluster_links",
      source: "site",
      title: `Tie ${related.length} related pages to ${pathOf(pillar.url)}`,
      detail:
        "A pillar page works when the pages around it link in and it links back out. Today some of those links are missing, so the group doesn't read as one topic.",
      steps: [
        ...(toPillar.length > 0
          ? [
              `Add a link to ${pathOf(pillar.url)} from: ${list(toPillar)}. Put it in the first half of the page, with anchor text that names the pillar's topic, not "click here".`,
            ]
          : []),
        ...(fromPillar.length > 0
          ? [
              `Add a "Related reading" block on ${pathOf(pillar.url)} linking to: ${list(fromPillar)}.`,
            ]
          : []),
        "Link the closest two or three of these pages to each other as well.",
      ],
      evidence: [
        `${related.length} pages mention "${words.join(" / ")}".`,
        `${toPillar.length} don't link to the pillar, and the pillar doesn't link to ${fromPillar.length}.`,
      ],
      expect:
        "The pillar should gain internal links and start showing for broader searches. Compare its views 6 weeks later.",
      url: pillar.url,
      query: null,
      priority: scoreFor(
        ctx,
        50 + Math.min(16, related.length * 2),
        pillar.url,
      ),
      estClicks: null,
    });
  }
  return out;
}

const seen = (ctx: TaskContext, url: string) =>
  Math.max(
    viewsOf(ctx, url),
    ctx.engagement.get(pageKey(url) ?? "")?.views ?? 0,
  );

function stalePageTasks(ctx: TaskContext): TaskDraft[] {
  if (!ctx.site) return [];
  const now = Date.now();
  const stale = ctx.site.pages
    .map((p) => {
      const stamp = p.modifiedAt ? Date.parse(p.modifiedAt) : Number.NaN;
      return {
        p,
        days: Number.isNaN(stamp) ? null : Math.floor((now - stamp) / DAY_MS),
      };
    })
    .filter(
      (x): x is { p: SitePage; days: number } =>
        x.days !== null &&
        x.days >= STALE_DAYS &&
        seen(ctx, x.p.url) >= MIN_VIEWS &&
        ["service", "article", "tool"].includes(kindOf(x.p)),
    );
  if (stale.length === 0) return [];
  const top = sort(stale, (a, b) => seen(ctx, b.p.url) - seen(ctx, a.p.url));
  return [
    {
      key: "content:stale",
      category: "content",
      type: "refresh_stale",
      source: "site",
      title: `Refresh ${stale.length} busy ${stale.length === 1 ? "page" : "pages"} not edited in 6+ months`,
      detail:
        "These pages still get visits, but their figures and examples are getting old. Pages kept current tend to hold their spot and are likelier to be quoted in AI answers.",
      steps: [
        "For each page: update figures, dates and screenshots, add one new example or result, and fix anything that is no longer true.",
        'Add a visible "Updated <month year>" line, then re-publish.',
        "Send the address to IndexNow and request indexing in Search Console.",
        ...top
          .slice(0, LIST)
          .map(
            ({ p, days }) =>
              `${pathOf(p.url)}: last edited ${Math.round(days / 30)} months ago, ${seen(ctx, p.url).toLocaleString()} views.`,
          ),
      ],
      evidence: [
        `${stale.length} pages with 100+ views and no edit in ${STALE_DAYS}+ days.`,
      ],
      expect:
        "Clicks on these pages should hold or grow instead of decaying. Check in a month.",
      url: null,
      query: null,
      priority: 55 + Math.min(14, stale.length * 2),
      estClicks: null,
    },
  ];
}

function trustTasksFor(ctx: TaskContext): TaskDraft[] {
  if (!ctx.site) return [];
  const out: TaskDraft[] = [];
  const articles = ctx.site.pages.filter((p) => kindOf(p) === "article");
  const named = articles.filter((p) => p.schemaTypes.includes("Person"));
  if (articles.length >= 3 && named.length === 0) {
    out.push({
      key: "onpage:authors",
      category: "onpage",
      type: "author_byline",
      source: "site",
      title: `Put a named author and short bio on your ${articles.length} articles`,
      detail:
        "Google's guidance on helpful content asks who created the content and whether the reader can see their background. Anonymous articles give nothing to trust.",
      steps: [
        "Create a page for each writer: real name, role, a photo, two or three lines of actual experience and links to their profiles.",
        "Show a byline at the top of every article that links to that page.",
        "Add Person schema for the author (name, URL, sameAs links). Only use real people. Google warns against invented authors.",
      ],
      evidence: [`${articles.length} articles, none with author markup.`],
      expect:
        "Articles should show an author in results and read as more trustworthy. This is a quality signal, so judge it over a quarter.",
      url: null,
      query: null,
      priority: 48,
      estClicks: null,
    });
  }
  const about = ctx.site.pages.some((p) =>
    /\/(about|team|our-story|who-we-are)/i.test(p.url),
  );
  if (!about && ctx.site.pages.length >= 10) {
    out.push({
      key: "content:about",
      category: "content",
      type: "about_page",
      source: "site",
      title: "Add an About page that names the people and the proof",
      detail:
        "Buyers and search engines both look for who is behind a business. No page on the site says.",
      steps: [
        "Write an About page with the team's names and photos, years of experience, notable clients and awards.",
        "Add Organization schema with your logo and sameAs links to your LinkedIn, Instagram and Google profile.",
        "Link it from the footer and the main menu.",
      ],
      evidence: ["No About or Team page found."],
      expect:
        "A trust page that service pages and your Google profile can point to.",
      url: null,
      query: null,
      priority: 46,
      estClicks: null,
    });
  }
  return out;
}

export function trustTasks(ctx: TaskContext): TaskDraft[] {
  return [
    ...clusterLinkTasks(ctx),
    ...stalePageTasks(ctx),
    ...trustTasksFor(ctx),
  ];
}
