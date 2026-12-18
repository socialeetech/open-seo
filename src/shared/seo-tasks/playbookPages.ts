import { sort } from "remeda";
import { pageKey } from "@/shared/page-key";
import {
  pathOf,
  scoreFor,
  topicWords,
  viewsOf,
  type TaskContext,
} from "./context";
import { existingPageFor, judge, kindOf, type Verdict } from "./quality";
import type { SitePage, TaskDraft } from "./types";
import {
  QUESTION,
  INFO_QUERY,
  MAX_SUPPORT_PER_PILLAR,
  cap,
  covers,
  distinctiveWords,
  pillarsOf,
} from "./playbookShared";

// A search that names the pillar's own subject is on topic by definition, so
// only learner searches ("course", "jobs") and places the site never mentions
// are turned away.
const suitable = (v: Verdict | undefined) =>
  !!v && v.relevance !== "learner" && !v.foreignPlace;

export function supportPageTasks(ctx: TaskContext): TaskDraft[] {
  if (!ctx.site) return [];
  const pages = ctx.site.pages;
  const out: TaskDraft[] = [];
  const used = new Set<string>();
  const searches = [
    ...ctx.rows.map((r) => ({ query: r.query, size: r.impressions })),
    ...ctx.demand.map((d) => ({ query: d.keyword, size: d.volume })),
  ];
  const verdicts = judge(ctx, searches);
  for (const pillar of pillarsOf(ctx)) {
    const words = distinctiveWords(ctx, topicWords(pillar.title).slice(0, 4));
    // A pillar with nothing distinctive in its name ("Marketing services")
    // can't tell a supporting search from any other marketing search.
    if (words.length === 0) continue;
    const matching = searches.filter((s) => {
      const q = s.query.toLowerCase();
      return (
        s.size >= 50 &&
        suitable(verdicts.get(q)) &&
        INFO_QUERY.test(q) &&
        words.some((w) => q.includes(w)) &&
        !used.has(q) &&
        !pages.some((p) => covers(p, topicWords(q))) &&
        !existingPageFor(ctx, q)
      );
    });
    const candidates = sort(matching, (a, b) => b.size - a.size);
    for (const c of candidates.slice(0, MAX_SUPPORT_PER_PILLAR)) {
      const q = c.query.toLowerCase();
      used.add(q);
      out.push({
        key: `content:support:${q}`,
        category: "content",
        type: "support_page",
        source: "site",
        title: `Write "${cap(q)}" to support ${pathOf(pillar.url)}`,
        detail: `A supporting article on a closely related search gives the pillar page links from a page that is about the same thing. That is how a pillar builds authority.`,
        steps: [
          `Write a full article for "${q}": answer it in the first 60 words, then go deeper than the pages that rank now.`,
          `Link to ${pathOf(pillar.url)} from the article with a descriptive anchor (the pillar's topic, not "click here"), in the first third of the page.`,
          `Add a link back from ${pathOf(pillar.url)} to the new article, in a "related reading" block or the matching section.`,
          "Link it to one or two sibling supporting articles too, so the group reads as one cluster.",
          "Publish, then send the address to IndexNow and request indexing.",
        ],
        evidence: [
          `About ${c.size.toLocaleString()} searches for it.`,
          `${pathOf(pillar.url)} has ${pillar.inbound} links pointing at it.`,
          "No page on the site is about this search yet.",
        ],
        expect:
          "The pillar should pick up more internal links and start showing for broader searches. Compare its views 6 weeks after the new page is indexed.",
        url: pillar.url,
        query: q,
        priority: scoreFor(
          ctx,
          50 + Math.min(20, Math.log10(1 + c.size) * 6),
          pillar.url,
        ),
        estClicks: null,
      });
    }
  }
  return out;
}

export function faqTasks(ctx: TaskContext): TaskDraft[] {
  if (!ctx.site) return [];
  const out: TaskDraft[] = [];
  for (const page of ctx.site.pages) {
    const key = pageKey(page.url);
    if (!key) continue;
    const questions = ctx.rows.filter(
      (r) =>
        pageKey(r.page) === key &&
        r.impressions >= 5 &&
        QUESTION.test(r.query) &&
        !page.headings.some((h) =>
          h.toLowerCase().includes(r.query.toLowerCase()),
        ),
    );
    const asked = sort(
      questions,
      (a, b) => b.impressions - a.impressions,
    ).slice(0, 6);
    if (asked.length < 2) continue;
    const hasFaqSchema = page.schemaTypes.includes("FAQPage");
    out.push({
      key: `content:faq:${key}`,
      category: "content",
      type: "faq_add",
      source: "gsc",
      title: `Add ${asked.length} FAQs to ${pathOf(page.url)}`,
      detail:
        "People already reach this page by asking these questions, but nothing on it answers them in a heading.",
      steps: [
        `Add a "Frequently asked questions" section near the bottom of ${pathOf(page.url)} with one H3 per question:`,
        ...asked.map(
          (a) => `"${cap(a.query)}?" (${a.impressions.toLocaleString()} views)`,
        ),
        "Answer each in 40 to 60 words, in plain words a customer would use. Don't copy the page's own text.",
        hasFaqSchema
          ? "The page already has FAQ markup. Update it so it lists the new questions."
          : "Then add FAQPage schema for the same questions (see the schema task for this page).",
      ],
      evidence: asked.map(
        (a) =>
          `"${a.query}": ${a.impressions.toLocaleString()} views, spot ${a.position.toFixed(1)}.`,
      ),
      expect:
        "Clear answers under matching headings tend to win more of these searches and are easier for AI answers to quote.",
      url: page.url,
      query: asked[0]?.query ?? null,
      priority: scoreFor(ctx, 55, page.url),
      estClicks: null,
    });
  }
  return out;
}

type SchemaKind = { type: string; label: string; json: string };

const org =
  '"provider":{"@type":"Organization","name":"<brand>","url":"<home URL>"}';
const FAQ_SCHEMA: SchemaKind = {
  type: "FAQPage",
  label: "FAQPage",
  json: `{"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":"<question>","acceptedAnswer":{"@type":"Answer","text":"<answer>"}}]}`,
};

/** The one main schema type that fits what the page is. Pages with nothing
 *  sensible to mark up (policies, thin pages) get none. */
function mainSchemaFor(page: SitePage): SchemaKind | null {
  const title = page.title.replace(/"/g, "'");
  switch (kindOf(page)) {
    case "case":
      return {
        type: "Article",
        label: "Article (case study)",
        json: `{"@context":"https://schema.org","@type":"Article","headline":"${title}","author":{"@type":"Organization","name":"<brand>"},"datePublished":"<YYYY-MM-DD>","image":"<main image URL>"}`,
      };
    case "article":
      return {
        type: "Article",
        label: "Article",
        json: `{"@context":"https://schema.org","@type":"Article","headline":"${title}","author":{"@type":"Person","name":"<author>"},"datePublished":"<YYYY-MM-DD>","dateModified":"<YYYY-MM-DD>","image":"<main image URL>"}`,
      };
    case "tool":
      return {
        type: "WebApplication",
        label: "WebApplication",
        json: `{"@context":"https://schema.org","@type":"WebApplication","name":"${title}","applicationCategory":"BusinessApplication","operatingSystem":"Any","offers":{"@type":"Offer","price":"0","priceCurrency":"INR"}}`,
      };
    case "glossary":
      return {
        type: "DefinedTerm",
        label: "DefinedTerm",
        json: `{"@context":"https://schema.org","@type":"DefinedTerm","name":"<the term>","description":"<one-sentence definition>","inDefinedTermSet":"<glossary URL>"}`,
      };
    case "service":
      return page.words >= 300
        ? {
            type: "Service",
            label: "Service",
            json: `{"@context":"https://schema.org","@type":"Service","name":"${title}",${org},"areaServed":"<city or country>","description":"<one sentence>"}`,
          }
        : null;
    default:
      return null;
  }
}

export function schemaTasks(ctx: TaskContext): TaskDraft[] {
  if (!ctx.site) return [];
  const out: TaskDraft[] = [];
  const ranked = sort(
    ctx.site.pages.filter((p) => p.role !== "home"),
    (a, b) => viewsOf(ctx, b.url) - viewsOf(ctx, a.url),
  ).slice(0, 25);
  for (const page of ranked) {
    const key = pageKey(page.url);
    if (!key) continue;
    const faq =
      ctx.rows.filter(
        (r) =>
          pageKey(r.page) === key &&
          QUESTION.test(r.query) &&
          r.impressions >= 5,
      ).length >= 2 || page.questionHeadings >= 3;
    const wanted = [
      mainSchemaFor(page),
      faq && kindOf(page) !== "legal" ? FAQ_SCHEMA : null,
    ];
    for (const kind of wanted) {
      if (!kind || page.schemaTypes.includes(kind.type)) continue;
      out.push({
        key:
          kind.type === "FAQPage"
            ? `onpage:schema:faq:${key}`
            : `onpage:schema:${key}`,
        category: "onpage",
        type: "page_schema",
        source: "site",
        title: `Add ${kind.label} schema to ${pathOf(page.url)}`,
        detail:
          "Schema tells search engines and AI tools what kind of page this is. It isn't a ranking boost on its own, but it makes the page easier to understand and eligible for richer results.",
        steps: [
          `Add this as JSON-LD in the page (an SEO plugin's schema box works), filled with the real details: ${kind.json}`,
          "Only mark up what is visible on the page. Don't add questions or reviews that aren't there.",
          "Check it in Google's Rich Results Test, then save.",
        ],
        evidence: [
          page.schemaTypes.length > 0
            ? `Currently has: ${page.schemaTypes.join(", ")}.`
            : "No structured data found on the page.",
        ],
        expect:
          "The page should validate cleanly. Watch its views over the next month.",
        url: page.url,
        query: null,
        priority: scoreFor(ctx, 38, page.url),
        estClicks: null,
      });
    }
  }
  return groupSchema(out);
}

const MAX_SCHEMA_SOLO = 5;

/** The best few pages keep their own task. The rest of each kind become one
 *  list, so a long site doesn't open thirty near-identical jobs. */
function groupSchema(tasks: TaskDraft[]): TaskDraft[] {
  if (tasks.length <= MAX_SCHEMA_SOLO) return tasks;
  const ordered = sort(tasks, (a, b) => b.priority - a.priority);
  const solo = ordered.slice(0, MAX_SCHEMA_SOLO);
  const byKind = new Map<string, TaskDraft[]>();
  for (const t of ordered.slice(MAX_SCHEMA_SOLO)) {
    const kind = /^Add (.+?) schema/.exec(t.title)?.[1] ?? "structured data";
    byKind.set(kind, [...(byKind.get(kind) ?? []), t]);
  }
  const groups = [...byKind].map(([kind, items]): TaskDraft => {
    const slug = kind.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    return {
      key: `onpage:schema:rest:${slug}`,
      category: "onpage",
      type: "page_schema",
      source: "site",
      title: `Add ${kind} schema to ${items.length} more ${items.length === 1 ? "page" : "pages"}`,
      detail: items[0].detail,
      steps: [
        `Add ${kind} JSON-LD to each page below, filled with the real details. An SEO plugin's schema box works, or one template for the whole group.`,
        "Only mark up what is visible on the page.",
        ...items.slice(0, 15).map((t) => (t.url ? pathOf(t.url) : t.title)),
        ...(items.length > 15 ? [`And ${items.length - 15} more.`] : []),
        "Check one page of each kind in Google's Rich Results Test.",
      ],
      evidence: [`${items.length} pages are missing it.`],
      expect:
        "The pages should validate cleanly. Watch their views over the next month.",
      url: null,
      query: null,
      priority: Math.max(...items.map((t) => t.priority)) - 4,
      estClicks: null,
    };
  });
  return [...solo, ...groups];
}
