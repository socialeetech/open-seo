import { sort } from "remeda";
import { pageKey } from "@/shared/page-key";
import { pathOf, scoreFor, topicWords, type TaskContext } from "./context";
import { pillarsOf } from "./playbookShared";
import { kindOf } from "./quality";
import type { SitePage, TaskDraft } from "./types";

// Jobs that come from what the data says is going wrong right now: two pages
// fighting for one search, visitors who never turn into leads, an AI answer we
// aren't in, and pages too slow to hold people.

const MAX_PER_KIND = 5;
const MIN_VISITS = 100;

const pageFor = (ctx: TaskContext, url: string): SitePage | undefined =>
  ctx.site?.pages.find((p) => pageKey(p.url) === pageKey(url));

function cannibalisationTasks(ctx: TaskContext): TaskDraft[] {
  const out: TaskDraft[] = [];
  const ranked = sort(ctx.conflicts, (a, b) => b.priority - a.priority);
  for (const conflict of ranked) {
    const pages = sort(conflict.pages, (a, b) => b.clicks - a.clicks);
    const [keep, ...others] = pages;
    if (!keep || others.length === 0) continue;
    // Calculators, glossary entries and policies are meant to sit apart.
    const kinds = pages.map((p) => {
      const found = pageFor(ctx, p.page);
      return found ? kindOf(found) : "service";
    });
    if (kinds.some((k) => k === "tool" || k === "glossary" || k === "legal"))
      continue;
    const top = conflict.queries[0]?.query ?? null;
    const rival = others[0];
    if (!rival) continue;
    out.push({
      key: `content:cannibal:${sort(
        pages.map((p) => pageKey(p.page) ?? p.page),
        (a, b) => a.localeCompare(b),
      ).join("|")}`,
      category: "content",
      type: "merge_pages",
      source: "gsc",
      title: `${pathOf(keep.page)} and ${pathOf(rival.page)} compete for ${conflict.queryCount} of the same searches`,
      detail:
        "When two pages answer the same search, Google splits the signals between them and often shows neither at its best. Pick one winner for each search.",
      steps: [
        `Open both pages and read the top searches they share: ${conflict.queries
          .slice(0, 4)
          .map((q) => `"${q.query}"`)
          .join(", ")}.`,
        `If they answer the same question: keep ${pathOf(keep.page)} (it gets the most clicks), move anything useful from ${pathOf(rival.page)} into it, 301 redirect the other, and update internal links to point at the winner.`,
        `If they serve different needs: change the title and main heading of ${pathOf(rival.page)} so it targets its own search, and remove links that use the shared search as anchor text.`,
        "Check Search Console for these searches in 4 weeks. One page should now hold the spot.",
      ],
      evidence: [
        ...pages.map(
          (p) =>
            `${pathOf(p.page)}: ${p.clicks} clicks, ${p.impressions.toLocaleString()} views, average spot ${p.position.toFixed(1)}.`,
        ),
        conflict.advice,
      ],
      expect:
        "Clicks for the shared searches should consolidate on one page and its average spot should improve.",
      url: keep.page,
      query: top,
      priority: scoreFor(
        ctx,
        52 + Math.min(18, conflict.queryCount * 2),
        keep.page,
      ),
      estClicks: null,
    });
    if (out.length >= MAX_PER_KIND) break;
  }
  return out;
}

const conversionSteps: Record<string, (target: string | null) => string[]> = {
  service: (target) => [
    'Put one clear next step above the fold, worded as the outcome ("Get a free audit"), not "Submit" or "Contact us".',
    `Show proof next to it: a result with a number, or a client quote${target ? `, linking to ${target}` : ""}.`,
    "Cut the form to what you need for a first call (name, email, phone, one question) and repeat the button at the bottom.",
    "Make sure the form and call button are tracked as Analytics key events so this page can be judged.",
  ],
  tool: () => [
    'After the result appears, show a next step tied to the number they just got ("Your ROAS is 1.8, want a free review?").',
    "Offer the result by email, so the visit leaves you a contact.",
    "Track the tool use and the follow-up click as key events.",
  ],
  article: (target) => [
    `Add a short inline box after the first section pointing to ${target ?? "the matching service page"}, in words that fit what the reader is trying to do.`,
    'Close the article with one specific offer (an audit, a template, a call) instead of a generic "contact us".',
    "Link the article from the service page it supports, so the path works both ways.",
  ],
};

function conversionTasks(ctx: TaskContext): TaskDraft[] {
  if (!ctx.site || ctx.engagement.size === 0) return [];
  const all = [...ctx.engagement.values()];
  const visits = all.reduce((a, b) => a + b.views, 0);
  const events = all.reduce((a, b) => a + b.keyEvents, 0);
  if (events === 0) {
    if (visits < 300) return [];
    return [
      {
        key: "technical:no-key-events",
        category: "technical",
        type: "conversion_tracking",
        source: "ga4",
        title: "Analytics has recorded no leads in 28 days",
        detail:
          "Without key events (form sent, call tapped, booking made) nothing on the site can be judged by what it earns, only by what it attracts.",
        steps: [
          "In GA4, mark your lead actions as key events: form submit, phone or WhatsApp click, booking, file download.",
          "Test each one yourself and confirm it shows up in GA4 Realtime.",
          "Come back after a week: this plan will then flag the pages that get visits but no leads.",
        ],
        evidence: [`${visits.toLocaleString()} visits and 0 key events.`],
        expect:
          "Key events appear in GA4 and the Action plan can rank pages by leads.",
        url: null,
        query: null,
        priority: 68,
        estClicks: null,
      },
    ];
  }
  const pillars = pillarsOf(ctx);
  const leaks = ctx.site.pages
    .map((p) => ({ p, e: ctx.engagement.get(pageKey(p.url) ?? "") }))
    .filter(
      (x): x is { p: SitePage; e: NonNullable<typeof x.e> } =>
        !!x.e &&
        x.e.views >= MIN_VISITS &&
        x.e.keyEvents === 0 &&
        ["service", "tool", "article"].includes(kindOf(x.p)),
    );
  return sort(leaks, (a, b) => b.e.views - a.e.views)
    .slice(0, MAX_PER_KIND)
    .map(({ p, e }) => {
      const kind = kindOf(p);
      const own = new Set(topicWords(p.title));
      const target =
        kind === "service"
          ? null
          : (pillars.find((q) => topicWords(q.title).some((w) => own.has(w))) ??
            pillars[0]);
      const targetPath = target ? pathOf(target.url) : null;
      return {
        key: `content:no-leads:${pageKey(p.url) ?? p.url}`,
        category: "content",
        type: "conversion_leak",
        source: "ga4",
        title: `${pathOf(p.url)} gets ${e.views.toLocaleString()} visits and no leads`,
        detail:
          "People are arriving and nothing on the page turns them into a conversation. This is often the cheapest win in the whole plan: the traffic is already there.",
        steps: (conversionSteps[kind] ?? conversionSteps.service ?? (() => []))(
          targetPath,
        ),
        evidence: [
          `${e.views.toLocaleString()} visits, 0 key events in 28 days.`,
          e.avgSeconds !== null
            ? `Average time on the page ${Math.round(e.avgSeconds)}s.`
            : "No engagement time available.",
        ],
        expect:
          "Key events per visit on this page should rise. Compare in GA4 4 weeks after the change.",
        url: p.url,
        query: ctx.topQuery.get(pageKey(p.url) ?? "")?.query ?? null,
        priority: scoreFor(ctx, 58 + (kind === "service" ? 10 : 0), p.url),
        estClicks: null,
      } satisfies TaskDraft;
    });
}

function aiAnswerTasks(ctx: TaskContext): TaskDraft[] {
  const rows = ctx.aiKeywords.filter(
    (k) => k.position !== null && k.position <= 30 && k.url,
  );
  return sort(rows, (a, b) => (a.position ?? 99) - (b.position ?? 99))
    .slice(0, MAX_PER_KIND)
    .map((k) => {
      const url = k.url ?? "";
      const inTop10 = (k.position ?? 99) <= 10;
      return {
        key: `content:ai-answer:${k.keyword}`,
        category: "content",
        type: "ai_answer",
        source: "web",
        title: inTop10
          ? `Make ${pathOf(url)} easy to quote in the AI answer for "${k.keyword}"`
          : `Win a spot in the AI answer for "${k.keyword}" (you're #${k.position})`,
        detail: inTop10
          ? "Google shows an AI answer for this search and you already rank on page one, which is where most cited pages come from. The job is to make one passage on the page the obvious thing to quote."
          : "Google shows an AI answer for this search. Pages in the top 10 are cited far more often, so the first job is to climb onto page one.",
        steps: [
          `Add a heading on ${pathOf(url)} worded as the search ("${k.keyword}"), and put a direct 40 to 60 word answer straight under it.`,
          "Back the answer with at least one specific figure, named source and year. Vague claims rarely get quoted.",
          "Add a short list or comparison table that sums up the options.",
          'Show an "Updated" date and the author\'s name, then update the page when anything changes.',
          inTop10
            ? "Check the AI answer again in a week and see whether the page is among the sources."
            : "Add internal links from your strongest related pages to push it onto page one first.",
        ],
        evidence: [
          "Google shows an AI Overview for this tracked search.",
          `${pathOf(url)} ranks #${k.position}.`,
        ],
        expect:
          "The page should start appearing as a source in the AI answer. This is a judgment call from practitioner studies, so track it in the rank tracker before and after.",
        url,
        query: k.keyword,
        priority: scoreFor(ctx, inTop10 ? 66 : 54, url),
        estClicks: null,
      } satisfies TaskDraft;
    });
}

function speedTasks(ctx: TaskContext): TaskDraft[] {
  const rows = ctx.speed.filter((s) => {
    const page = pageFor(ctx, s.url);
    return !page || kindOf(page) !== "legal";
  });
  return sort(rows, (a, b) => (a.score ?? 100) - (b.score ?? 100))
    .slice(0, MAX_PER_KIND)
    .map((s) => ({
      key: `technical:speed:${pageKey(s.url) ?? s.url}`,
      category: "technical",
      type: "page_speed_fix",
      source: "web",
      title: `Speed up ${pathOf(s.url)} on mobile${s.score !== null ? ` (score ${s.score})` : ""}`,
      detail:
        "Slow pages lose visitors before they read a word. Google uses real-user speed as one of its page experience signals, though it will still show a relevant slow page.",
      steps:
        s.opportunities.length > 0
          ? [
              ...s.opportunities.map(
                (o) =>
                  `${o.title}${o.savingsMs > 0 ? ` (saves about ${(o.savingsMs / 1000).toFixed(1)}s)` : ""}.`,
              ),
              "Re-run the speed check after the change.",
            ]
          : [
              "Open the Page speed screen and work through the top three suggestions for this page.",
            ],
      evidence: [
        `Latest mobile check: ${s.rating === "poor" ? "poor" : "needs work"}${s.lcpMs !== null ? `, main content in ${(s.lcpMs / 1000).toFixed(1)}s` : ""}.`,
      ],
      expect:
        "The mobile score and main-content time should improve on the next check.",
      url: s.url,
      query: null,
      priority: scoreFor(ctx, s.rating === "poor" ? 56 : 44, s.url),
      estClicks: null,
    }));
}

export function signalTasks(ctx: TaskContext): TaskDraft[] {
  return [
    ...cannibalisationTasks(ctx),
    ...conversionTasks(ctx),
    ...aiAnswerTasks(ctx),
    ...speedTasks(ctx),
  ];
}
