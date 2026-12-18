import { findGaps, type GapFunnel } from "@/shared/content-gaps/contentGaps";
import { pageKey } from "@/shared/page-key";
import { expectedCtr } from "@/shared/seo-plan/ctr";
import { pathOf, scoreFor, topicWords, type TaskContext } from "./context";
import {
  clusterQueries,
  existingPageFor,
  fitsBusiness,
  judge,
  kindOf,
  worthWriting,
} from "./quality";
import type { TaskDraft } from "./types";

const QUESTION =
  /^(what|how|why|when|which|who|where|can|does|do|is|are|should|will)\b/i;
const THIN_WORDS = 300;
const MAX_NEW_PAGE_TASKS = 25;
// Pages for people about to hire count most, then people comparing.
const FUNNEL_SCALE: Record<GapFunnel, number> = {
  bottom: 1.15,
  middle: 1,
  top: 0.8,
};

function relatedQueries(ctx: TaskContext, topic: string, limit = 5): string[] {
  const words = topicWords(topic);
  if (words.length === 0) return [];
  const seen = new Set<string>([topic.toLowerCase()]);
  const out: string[] = [];
  for (const row of ctx.rows) {
    const q = row.query.toLowerCase();
    if (seen.has(q) || row.impressions < 5) continue;
    if (words.some((w) => q.includes(w))) {
      seen.add(q);
      out.push(row.query);
      if (out.length >= limit) break;
    }
  }
  return out;
}

function newPageSteps(
  query: string,
  related: string[],
  nearest: string | null,
) {
  return [
    `Search "${query}" yourself and note what the top five pages cover. Cover the same ground, then add something they don't (a price table, a worked example, local detail).`,
    "Write a title and main heading that contain the search words, and answer the question in the first 60 words.",
    related.length > 0
      ? `Give each of these related searches its own heading or a Q&A line: ${related.join("; ")}.`
      : "Add a short Q&A section for the questions a customer would ask next.",
    nearest
      ? `Link to the new page from ${nearest}, and link back from it.`
      : "Link to the new page from the closest existing page and the menu if it deserves it.",
    "Publish, then send the address to IndexNow and request indexing in Search Console.",
  ];
}

type Candidate = {
  query: string;
  size: number;
  source: "gsc" | "site";
  type: "new_page" | "new_section";
  priority: number;
  estClicks: number | null;
  detail: string;
  evidence: string[];
  url: string | null;
  nearest: string | null;
  funnel: GapFunnel;
};

const FUNNEL_NOTE: Record<GapFunnel, string> = {
  bottom: "Buying intent: people searching this are close to hiring.",
  middle: "Comparing options: people searching this are weighing who to pick.",
  top: "Learning intent: people searching this are still finding out what it is.",
};

function sectionHome(ctx: TaskContext, url: string | undefined): boolean {
  const page = ctx.site?.pages.find((p) => p.url === url);
  return !!page && ["service", "article"].includes(kindOf(page));
}

function newPageTasks(ctx: TaskContext): TaskDraft[] {
  const pool: Candidate[] = [];
  const taken = new Set<string>();
  const gscSearches = ctx.opportunities
    .filter((o) => o.kind === "create")
    .map((o) => ({ query: o.query, size: o.volume ?? o.impressions }));
  const verdicts = judge(ctx, gscSearches);
  for (const opp of ctx.opportunities) {
    if (opp.kind !== "create") continue;
    taken.add(opp.query.toLowerCase());
    const verdict = verdicts.get(opp.query.toLowerCase());
    // Searches that have nothing to do with the business are not work.
    if (!worthWriting(verdict) || verdict?.coveredBy) continue;
    if (!fitsBusiness(ctx, opp.query) || existingPageFor(ctx, opp.query))
      continue;
    const funnel = verdict?.funnel ?? "top";
    pool.push({
      query: opp.query,
      size: opp.volume ?? opp.impressions,
      source: "gsc",
      type: "new_page",
      priority: Math.min(95, opp.priority * FUNNEL_SCALE[funnel]),
      estClicks: opp.estClicks,
      detail: opp.why,
      evidence: [
        FUNNEL_NOTE[funnel],
        `About ${opp.volume?.toLocaleString() ?? "?"} searches a month.`,
        opp.difficulty === null
          ? "Difficulty not researched."
          : `Keyword difficulty ${opp.difficulty}.`,
      ],
      url: null,
      nearest: null,
      funnel,
    });
  }
  // Keywords with demand that no page is about, found by reading the pages.
  if (ctx.site) {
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
    const gaps = findGaps(
      ctx.demand.map((d) => ({ ...d, cpc: null })),
      pages,
    );
    const placeChecks = judge(
      ctx,
      gaps.map((g) => ({ query: g.keyword, size: g.volume })),
    );
    for (const gap of gaps) {
      if (
        gap.relevance !== "on_topic" ||
        gap.status === "covered" ||
        taken.has(gap.keyword.toLowerCase()) ||
        !worthWriting(placeChecks.get(gap.keyword.toLowerCase())) ||
        !fitsBusiness(ctx, gap.keyword) ||
        existingPageFor(ctx, gap.keyword)
      )
        continue;
      // Pages for people ready to hire come first, then people comparing.
      const funnelBoost = { bottom: 14, middle: 6, top: 0 }[gap.funnel];
      const base = Math.min(
        95,
        35 + Math.log10(1 + gap.volume) * 14 + funnelBoost,
      );
      pool.push({
        query: gap.keyword,
        size: gap.volume,
        source: "site",
        // A section only makes sense on a page that sells or explains the
        // offer, not on a glossary entry or a calculator.
        type:
          gap.status === "gap" || !sectionHome(ctx, gap.page?.url)
            ? "new_page"
            : "new_section",
        priority: Math.round(base * 0.8),
        estClicks: Math.round(gap.volume * expectedCtr(8)),
        detail: gap.advice,
        evidence: [
          FUNNEL_NOTE[gap.funnel],
          `About ${gap.volume.toLocaleString()} searches a month.`,
          gap.status === "gap"
            ? "No page's title, address or headings mention it."
            : `Only mentioned in passing on ${gap.page ? pathOf(gap.page.url) : "one page"}.`,
        ],
        url:
          gap.status === "weak" && sectionHome(ctx, gap.page?.url)
            ? (gap.page?.url ?? null)
            : null,
        nearest: gap.page ? pathOf(gap.page.url) : null,
        funnel: gap.funnel,
      });
    }
  }
  const out: TaskDraft[] = [];
  const clusters = clusterQueries(pool.map((c) => ({ ...c })));
  for (const { lead, variants } of clusters) {
    const alsoCover = variants.map((v) => v.query);
    out.push({
      key: `content:new:${lead.query.toLowerCase()}`,
      category: "content",
      type: lead.type,
      source: lead.source,
      title:
        lead.type === "new_page"
          ? `Write a page for "${lead.query}"`
          : `Give "${lead.query}" its own section`,
      detail: lead.detail,
      steps: newPageSteps(
        lead.query,
        [...alsoCover, ...relatedQueries(ctx, lead.query)].slice(0, 6),
        lead.nearest,
      ),
      evidence:
        alsoCover.length > 0
          ? [
              ...lead.evidence,
              `One page can cover ${alsoCover.length} close variants: ${alsoCover.slice(0, 4).join("; ")}.`,
            ]
          : lead.evidence,
      expect:
        "Once indexed, the page should show up for this search in Search Console within weeks. Track it in the rank tracker.",
      url: lead.url,
      query: lead.query,
      priority: lead.priority,
      estClicks: lead.estClicks,
    });
  }
  out.sort((a, b) => b.priority - a.priority);
  return out.slice(0, MAX_NEW_PAGE_TASKS);
}

function answerTasks(ctx: TaskContext): TaskDraft[] {
  const out: TaskDraft[] = [];
  for (const opp of ctx.opportunities) {
    if (opp.kind !== "push" || !opp.page || !QUESTION.test(opp.query)) continue;
    const page = ctx.site?.pages.find(
      (p) => pageKey(p.url) === pageKey(opp.page ?? ""),
    );
    const asked = opp.query.toLowerCase();
    if (page?.headings.some((h) => h.toLowerCase().includes(asked))) continue;
    out.push({
      key: `content:answer:${asked}`,
      category: "content",
      type: "answer_section",
      source: "gsc",
      title: `Answer "${opp.query}" on ${pathOf(opp.page)}`,
      detail: `People ask this and the page shows at #${Math.round(opp.position ?? 0)}, but no heading answers it directly.`,
      steps: [
        `Add a heading on ${pathOf(opp.page)} worded as the question: "${opp.query}".`,
        "Put a direct answer of 40 to 60 words straight under it, then the detail.",
        "Add a list, table or example if the answer has steps or options.",
      ],
      evidence: [`${opp.impressions.toLocaleString()} views in 28 days.`],
      expect:
        "A clear answer under a matching heading often lifts the page for that search and makes it easier to quote in AI answers.",
      url: opp.page,
      query: opp.query,
      priority: opp.priority,
      estClicks: opp.estClicks,
    });
  }
  return out;
}

function thinAndRefreshTasks(ctx: TaskContext): TaskDraft[] {
  const out: TaskDraft[] = [];
  for (const d of ctx.decay) {
    out.push({
      key: `content:refresh:${pageKey(d.page) ?? d.page}`,
      category: "content",
      type: "refresh",
      source: "gsc",
      title: `Refresh ${pathOf(d.page)} (${d.changePct}% clicks)`,
      detail: d.advice,
      steps: [
        "Open the live results for its main search and note what the pages above it now include.",
        "Update dates, figures and anything out of date, and add the sections the others have.",
        "Keep the address the same. Re-publish and request indexing.",
        ...(d.lostQueries.length > 0
          ? [
              `It lost most on: ${d.lostQueries.map((q) => q.query).join("; ")}. Make sure each is answered clearly.`,
            ]
          : []),
      ],
      evidence: [
        `${d.clicksNow} clicks now against ${d.clicksBefore} in the 28 days before.`,
        `Average spot ${d.positionNow.toFixed(1)} against ${d.positionBefore.toFixed(1)}.`,
      ],
      expect:
        "Clicks and average spot for this page should recover within one to two months of the update.",
      url: d.page,
      query: d.lostQueries[0]?.query ?? null,
      priority: d.priority,
      estClicks: Math.max(0, d.clicksBefore - d.clicksNow),
    });
  }
  if (!ctx.site) return out;
  const thin = ctx.site.pages
    .filter((p) => p.words > 0 && p.words < THIN_WORDS && p.type !== "product")
    .map((p) => ({ p, task: scoreFor(ctx, 45, p.url) }));
  thin.sort((a, b) => b.task - a.task);
  for (const { p, task } of thin) {
    out.push({
      key: `content:thin:${pageKey(p.url) ?? p.url}`,
      category: "content",
      type: "thin",
      source: "site",
      title: `Expand ${pathOf(p.url)} (${p.words} words)`,
      detail:
        "Very short pages rarely hold a ranking for anything competitive.",
      steps: [
        `Decide what ${pathOf(p.url)} should rank for, then add the sections a searcher expects: what it is, who it's for, how it works, cost or next step, and common questions.`,
        "If there's nothing more to say, merge it into a stronger page and redirect it.",
      ],
      evidence: [`${p.words} words.`],
      expect:
        "A fuller page should earn more search views. Compare its views 4 weeks after the edit.",
      url: p.url,
      query: ctx.topQuery.get(pageKey(p.url) ?? "")?.query ?? null,
      priority: task,
      estClicks: null,
    });
  }
  return out;
}

export function contentTasks(ctx: TaskContext): TaskDraft[] {
  return [
    ...newPageTasks(ctx),
    ...answerTasks(ctx),
    ...thinAndRefreshTasks(ctx),
  ];
}
