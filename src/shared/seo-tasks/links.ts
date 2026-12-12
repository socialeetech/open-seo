import { pageKey } from "@/shared/page-key";
import { pathOf, scoreFor, topicWords, type TaskContext } from "./context";
import type { SitePage, TaskDraft } from "./types";

const MAX_SOURCES = 3;

type Source = { page: SitePage; matched: number };

/** Pages that already talk about the target's topic but don't link to it. */
function findSources(
  ctx: TaskContext,
  target: SitePage,
  topic: string,
  linked: Set<string>,
): Source[] {
  const words = topicWords(topic);
  if (words.length === 0 || !ctx.site) return [];
  const need = Math.max(1, Math.ceil(words.length * 0.6));
  const found: Source[] = [];
  for (const page of ctx.site.pages) {
    if (page.url === target.url || linked.has(page.url)) continue;
    const body =
      `${page.title} ${page.headings.join(" ")} ${page.text}`.toLowerCase();
    const matched = words.filter((w) => body.includes(w)).length;
    if (matched >= need) found.push({ page, matched });
  }
  found.sort(
    (a, b) => b.matched - a.matched || b.page.inbound - a.page.inbound,
  );
  return found.slice(0, MAX_SOURCES);
}

function stepsFor(target: SitePage, anchor: string, sources: Source[]) {
  if (sources.length === 0) {
    return [
      `No page on the site talks about "${anchor}" yet. Add a short paragraph on the closest related page and link it to ${pathOf(target.url)}.`,
      "Use the words people search as the link text, not 'click here'.",
    ];
  }
  return [
    ...sources.map(
      (s) =>
        `On ${pathOf(s.page.url)} ("${s.page.title}"): find where it mentions the topic and link "${anchor}" to ${pathOf(target.url)}.`,
    ),
    "Use plain, descriptive link text. Add the links inside the body text, not only in a menu or footer.",
  ];
}

function linkedFrom(ctx: TaskContext): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const edge of ctx.site?.edges ?? []) {
    const set = map.get(edge.to) ?? new Set<string>();
    set.add(edge.from);
    map.set(edge.to, set);
  }
  return map;
}

export function linkTasks(ctx: TaskContext): TaskDraft[] {
  const site = ctx.site;
  if (!site) return [];
  const into = linkedFrom(ctx);
  const byKey = new Map<string, SitePage>();
  for (const page of site.pages) {
    const key = pageKey(page.url);
    if (key) byKey.set(key, page);
  }
  const drafts: TaskDraft[] = [];
  const seen = new Set<string>();

  const add = (item: {
    page: SitePage;
    kind: "orphan" | "boost" | "dead_end";
    topic: string;
    base: number;
    why: string;
    estClicks: number | null;
  }) => {
    const { page, kind, topic, base, why, estClicks } = item;
    const key = pageKey(page.url);
    if (!key || seen.has(`${kind}:${key}`)) return;
    seen.add(`${kind}:${key}`);
    const linked = into.get(page.url) ?? new Set<string>();
    const sources = findSources(ctx, page, topic, linked);
    const noun = kind === "dead_end" ? "Link out from" : "Link to";
    drafts.push({
      key: `links:${kind}:${key}`,
      category: "links",
      type: kind,
      source: "site",
      title: `${noun} ${pathOf(page.url)}`,
      detail: why,
      steps: stepsFor(page, topic, sources),
      evidence: [
        `${page.inbound} pages link to it, it links to ${page.outbound}.`,
        ...sources.map(
          (s) => `${pathOf(s.page.url)} already mentions the topic.`,
        ),
      ],
      expect:
        "Pages that get more internal links are found and trusted more. Watch this page's views and average spot in Search Console over the next 4 weeks.",
      url: page.url,
      query: topic,
      priority: scoreFor(ctx, base, page.url),
      estClicks,
    });
  };

  for (const opp of ctx.opportunities) {
    if (opp.kind === "create" || !opp.page) continue;
    const page = byKey.get(pageKey(opp.page) ?? "");
    if (!page || page.inbound > 3) continue;
    add({
      page,
      kind: "boost",
      topic: opp.query,
      base: opp.priority,
      why: `It ranks #${Math.round(opp.position ?? 0)} for "${opp.query}" but only ${page.inbound} ${page.inbound === 1 ? "page links" : "pages link"} to it. More links from related pages tell search engines it matters.`,
      estClicks: opp.estClicks,
    });
  }
  for (const page of site.pages) {
    if (page.role === "home") continue;
    const topic =
      ctx.topQuery.get(pageKey(page.url) ?? "")?.query ?? page.title;
    if (page.inbound === 0) {
      add({
        page,
        kind: "orphan",
        topic,
        base: 72,
        why: "Nothing on the site links to this page, so search engines can only find it through the sitemap and visitors can't reach it.",
        estClicks: null,
      });
    } else if (page.outbound === 0 && page.words > 200) {
      add({
        page,
        kind: "dead_end",
        topic,
        base: 40,
        why: "This page links to nothing else on the site. Readers and crawlers reach it and stop.",
        estClicks: null,
      });
    }
  }
  drafts.sort((a, b) => b.priority - a.priority);
  return drafts;
}
