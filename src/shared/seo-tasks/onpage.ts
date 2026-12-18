import { pageKey } from "@/shared/page-key";
import {
  pathOf,
  scoreFor,
  topicWords,
  viewsOf,
  type TaskContext,
} from "./context";
import type { SitePage, TaskDraft } from "./types";

const TITLE_MAX = 60;
const TITLE_MIN = 25;
const META_MAX = 160;
const META_MIN = 70;
const MAX_SOLO = 5;
const SOLO_VIEWS = 50;
const MAX_LISTED = 12;

type Check = {
  type: string;
  base: number;
  label: string;
  fails: (p: SitePage) => boolean;
  fix: string;
  why: string;
};

const titleOf = (p: SitePage) => (p.metaTitle ?? p.title).trim();

const CHECKS: Check[] = [
  {
    type: "no_meta_description",
    base: 62,
    label: "meta description",
    fails: (p) => !p.metaDescription?.trim(),
    fix: "Write a 120 to 155 character description that says what the page offers and why to click. Use the main search words once, naturally.",
    why: "Without one, Google writes its own from the page, which is often a poor pitch.",
  },
  {
    type: "meta_too_long",
    base: 30,
    label: "long meta description",
    fails: (p) => (p.metaDescription?.length ?? 0) > META_MAX,
    fix: "Trim to about 155 characters and put the point in the first 120.",
    why: "Google cuts long descriptions off mid-sentence.",
  },
  {
    type: "meta_too_short",
    base: 28,
    label: "short meta description",
    fails: (p) => {
      const n = p.metaDescription?.trim().length ?? 0;
      return n > 0 && n < META_MIN;
    },
    fix: "Expand to 120 to 155 characters with what the page offers and a reason to click.",
    why: "A very short description wastes the space under your title.",
  },
  {
    type: "title_too_long",
    base: 45,
    label: "long title",
    fails: (p) => titleOf(p).length > TITLE_MAX,
    fix: "Cut the title to about 55 characters with the main search words first and the brand last.",
    why: "Titles over about 60 characters get cut off in results, so the end of your pitch is lost.",
  },
  {
    type: "title_too_short",
    base: 35,
    label: "short title",
    fails: (p) => titleOf(p).length > 0 && titleOf(p).length < TITLE_MIN,
    fix: "Extend the title to 40 to 55 characters: the search words, a benefit, then the brand.",
    why: "A bare one or two word title says little about the page.",
  },
  {
    type: "h1_missing",
    base: 58,
    label: "missing main heading",
    fails: (p) => p.h1 === 0 && p.words > 0,
    fix: "Add one H1 that names the page's topic in the words people search.",
    why: "The main heading is the clearest statement of what a page is about.",
  },
  {
    type: "h1_multiple",
    base: 32,
    label: "more than one main heading",
    fails: (p) => p.h1 > 1,
    fix: "Keep one H1 and turn the others into H2.",
    why: "Several H1s blur which topic the page is about.",
  },
  {
    type: "no_subheadings",
    base: 34,
    label: "long page without subheadings",
    fails: (p) => p.words > 800 && p.h2 === 0,
    fix: "Break the page into sections with H2 headings, each worded as the question or topic it answers.",
    why: "Headings let readers and search engines find the part that answers them.",
  },
  {
    type: "image_alt",
    base: 30,
    label: "images without alt text",
    fails: (p) => p.imagesMissingAlt > 0,
    fix: "Add short, accurate alt text to each image. Describe what it shows, not a keyword list.",
    why: "Alt text is how search engines and screen readers understand images.",
  },
];

function describePage(p: SitePage, check: Check): string {
  const bits: Record<string, string> = {
    no_meta_description: "no description",
    meta_too_long: `${p.metaDescription?.length ?? 0} characters`,
    meta_too_short: `${p.metaDescription?.length ?? 0} characters`,
    title_too_long: `${titleOf(p).length} characters`,
    title_too_short: `${titleOf(p).length} characters`,
    h1_missing: "no H1",
    h1_multiple: `${p.h1} H1s`,
    no_subheadings: `${p.words} words, no H2`,
    image_alt: `${p.imagesMissingAlt} of ${p.imageCount} images`,
  };
  return `${pathOf(p.url)}: ${bits[check.type] ?? check.label}`;
}

function hygiene(ctx: TaskContext, pages: SitePage[]): TaskDraft[] {
  const out: TaskDraft[] = [];
  for (const check of CHECKS) {
    const failing = pages.filter(check.fails);
    if (failing.length === 0) continue;
    failing.sort((a, b) => viewsOf(ctx, b.url) - viewsOf(ctx, a.url));
    const solo = failing
      .filter((p) => viewsOf(ctx, p.url) >= SOLO_VIEWS)
      .slice(0, MAX_SOLO);
    const soloKeys = new Set(solo.map((p) => p.url));
    for (const p of solo) {
      out.push({
        key: `onpage:${check.type}:${pageKey(p.url) ?? p.url}`,
        category: "onpage",
        type: check.type,
        source: "site",
        title: `Fix ${check.label} on ${pathOf(p.url)}`,
        detail: check.why,
        steps: [check.fix, "Save, then confirm the change on the live page."],
        evidence: [
          describePage(p, check),
          `${viewsOf(ctx, p.url).toLocaleString()} views in 28 days.`,
        ],
        expect:
          "Compare this page's click rate and average spot in Search Console 3 to 4 weeks after the edit.",
        url: p.url,
        query: ctx.topQuery.get(pageKey(p.url) ?? "")?.query ?? null,
        priority: scoreFor(ctx, check.base, p.url),
        estClicks: null,
      });
    }
    const rest = failing.filter((p) => !soloKeys.has(p.url));
    if (rest.length === 0) continue;
    out.push({
      key: `onpage:${check.type}:rest`,
      category: "onpage",
      type: check.type,
      source: "site",
      title: `Fix ${check.label} on ${rest.length} ${rest.length === 1 ? "page" : "pages"}`,
      detail: check.why,
      steps: [
        check.fix,
        ...rest.slice(0, MAX_LISTED).map((p) => describePage(p, check)),
        ...(rest.length > MAX_LISTED
          ? [
              `And ${rest.length - MAX_LISTED} more. The list shrinks as you fix them.`,
            ]
          : []),
      ],
      evidence: [`${rest.length} pages affected.`],
      // A page's views drift, so it can slide between its own task and this
      // one. Listing its own key here stops that from looking like a fix.
      covers: rest.map(
        (p) => `onpage:${check.type}:${pageKey(p.url) ?? p.url}`,
      ),
      expect:
        "Sitewide hygiene. Measure by the share of pages passing, which this list tracks, and by click rate over 4 weeks.",
      url: null,
      query: null,
      priority: scoreFor(ctx, check.base - 8, null),
      estClicks: null,
    });
  }
  return out;
}

function duplicates(ctx: TaskContext, pages: SitePage[]): TaskDraft[] {
  const out: TaskDraft[] = [];
  const groups = (pick: (p: SitePage) => string | null) => {
    const map = new Map<string, SitePage[]>();
    for (const p of pages) {
      const value = pick(p)?.trim().toLowerCase();
      if (!value) continue;
      map.set(value, [...(map.get(value) ?? []), p]);
    }
    return [...map.values()].filter((g) => g.length > 1);
  };
  const specs = [
    {
      type: "duplicate_title",
      label: "title",
      list: groups((p) => titleOf(p)),
    },
    {
      type: "duplicate_meta",
      label: "meta description",
      list: groups((p) => p.metaDescription),
    },
  ];
  for (const spec of specs) {
    spec.list.forEach((group) => {
      const urls = group.map((p) => pathOf(p.url));
      out.push({
        key: `onpage:${spec.type}:${pageKey(group[0].url) ?? urls[0]}`,
        category: "onpage",
        type: spec.type,
        source: "site",
        title: `${group.length} pages share one ${spec.label}`,
        detail: `Pages that share a ${spec.label} compete with each other and look identical in results.`,
        steps: [
          `Give each page its own ${spec.label} that describes only that page.`,
          ...urls.map((u) => `Rewrite on ${u}.`),
        ],
        evidence: [`"${titleOf(group[0]).slice(0, 80)}"`],
        expect:
          "Each page should show its own snippet and stop splitting views with the others.",
        url: null,
        query: null,
        priority: scoreFor(ctx, 55, group[0].url),
        estClicks: null,
      });
    });
  }
  return out;
}

function queryAlignment(ctx: TaskContext, pages: SitePage[]): TaskDraft[] {
  const out: TaskDraft[] = [];
  for (const p of pages) {
    const top = ctx.topQuery.get(pageKey(p.url) ?? "");
    // A search the page barely ranks for isn't what it is about, so a title
    // change toward it would be chasing noise.
    if (!top || top.impressions < 30 || top.position > 40) continue;
    const words = topicWords(top.query);
    if (words.length === 0) continue;
    const head = `${titleOf(p)} ${p.headings.join(" ")}`.toLowerCase();
    const missing = words.filter((w) => !head.includes(w));
    if (missing.length === 0 || missing.length < Math.ceil(words.length / 2))
      continue;
    out.push({
      key: `onpage:query_in_title:${pageKey(p.url) ?? p.url}`,
      category: "onpage",
      type: "query_in_title",
      source: "gsc",
      title: `Say "${top.query}" in the title or heading of ${pathOf(p.url)}`,
      detail: `It's already shown ${top.impressions.toLocaleString()} times for "${top.query}", but its title and headings don't use ${missing.map((w) => `"${w}"`).join(", ")}.`,
      steps: [
        `Work "${top.query}" into the title, ideally near the start, and into the main heading.`,
        "Keep it readable. Write for the person searching, not for a robot.",
      ],
      evidence: [
        `Average spot ${top.position.toFixed(1)} for that search.`,
        `Title: "${titleOf(p)}"`,
      ],
      expect:
        "A title that matches the search usually lifts click rate and sometimes the spot. Compare after 3 to 4 weeks.",
      url: p.url,
      query: top.query,
      priority: scoreFor(ctx, 66, p.url),
      estClicks: null,
    });
  }
  out.sort((a, b) => b.priority - a.priority);
  return out;
}

function snippetTasks(ctx: TaskContext): TaskDraft[] {
  return ctx.opportunities
    .filter((o) => o.kind === "ctr" && o.page)
    .map((o) => ({
      key: `onpage:snippet:${pageKey(o.page ?? "") ?? o.page}:${o.query.toLowerCase()}`,
      category: "onpage" as const,
      type: "snippet",
      source: "gsc" as const,
      title: `Rewrite the snippet for "${o.query}"`,
      detail: o.why,
      steps: [
        `Open the live results for "${o.query}" and read the titles and descriptions above you.`,
        `Rewrite the title and description of ${pathOf(o.page ?? "")} to promise something they don't: a number, a year, a price, a guarantee.`,
        "Keep the title under 60 characters and the description under 160.",
      ],
      evidence: [o.action],
      expect:
        "Click rate for this search should rise within 2 to 4 weeks with no change in spot. That is the cleanest test we have.",
      url: o.page,
      query: o.query,
      priority: o.priority,
      estClicks: o.estClicks,
    }));
}

export function onpageTasks(ctx: TaskContext): TaskDraft[] {
  const pages = ctx.site?.pages ?? [];
  if (pages.length === 0) return snippetTasks(ctx);
  return [
    ...hygiene(ctx, pages),
    ...duplicates(ctx, pages),
    ...queryAlignment(ctx, pages),
    ...snippetTasks(ctx),
  ];
}
