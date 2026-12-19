import { sort } from "remeda";
import { pageKey } from "@/shared/page-key";
import type { GraphEdge, GraphNode } from "@/shared/site-map/linkGraph";
import { phrasesFor } from "@/shared/site-map/linkOpportunities";

// For one page: which pages link to it now, and which busy pages already say
// its name without linking. Plain phrase matching on the links editors placed
// in page content, so menus and footers are not seen.

export type LinkingPage = { url: string; title: string; anchor: string };
export type LinkIdea = {
  url: string;
  title: string;
  anchor: string;
  context: string;
};

const CONTEXT_WORDS = 8;
const MAX_IDEAS = 6;

const clean = (value: string) =>
  ` ${value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()} `;

export function linksToPage(input: {
  nodes: GraphNode[];
  edges: GraphEdge[];
  texts: Array<{ url: string; text: string }>;
  targetUrl: string;
  /** Views per page key, so the busiest pages are offered first. */
  views: Map<string, number>;
}): { linking: LinkingPage[]; ideas: LinkIdea[] } {
  const { nodes, edges, texts, targetUrl, views } = input;
  const target = pageKey(targetUrl);
  const title = new Map(nodes.map((n) => [pageKey(n.url) ?? n.url, n.title]));
  const linking = edges.flatMap((edge) =>
    pageKey(edge.to) === target && pageKey(edge.from) !== target
      ? [
          {
            url: edge.from,
            title: title.get(pageKey(edge.from) ?? "") ?? edge.from,
            anchor: edge.anchor,
          },
        ]
      : [],
  );
  const already = new Set(linking.map((l) => pageKey(l.url)));
  const node = nodes.find((n) => pageKey(n.url) === target);
  const phrases = phrasesFor(node?.title ?? "", targetUrl);
  const viewsOf = (url: string) => views.get(pageKey(url) ?? "") ?? 0;
  const ideas: LinkIdea[] = [];
  for (const source of sort(texts, (a, b) => viewsOf(b.url) - viewsOf(a.url))) {
    const key = pageKey(source.url);
    if (ideas.length >= MAX_IDEAS) break;
    if (key === target || already.has(key)) continue;
    const text = clean(source.text);
    for (const phrase of phrases) {
      const at = text.indexOf(` ${phrase} `);
      if (at < 0) continue;
      const before = text.slice(0, at).trim().split(" ");
      const after = text
        .slice(at + phrase.length + 2)
        .trim()
        .split(" ");
      ideas.push({
        url: source.url,
        title: title.get(key ?? "") ?? source.url,
        anchor: phrase,
        context: [
          ...before.slice(-CONTEXT_WORDS),
          phrase,
          ...after.slice(0, CONTEXT_WORDS),
        ].join(" "),
      });
      break;
    }
  }
  return { linking, ideas };
}
