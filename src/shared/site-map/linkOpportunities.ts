import { pageKey } from "@/shared/page-key";
import type { GraphEdge, GraphNode } from "./linkGraph";

// Where a page that few pages link to could get a link: a page that already
// says the target's name in its own words. Plain phrase matching, so every
// suggestion shows the sentence it came from and a person decides.

export type TextPage = { url: string; text: string };

export type LinkOpportunity = {
  to: string;
  toTitle: string;
  from: string;
  fromTitle: string;
  anchor: string;
  /** The words around the match, or null when no page names the target. */
  context: string | null;
  reason: "orphan" | "few_links";
};

// Pages with fewer inbound links than this are worth a look.
const FEW_LINKS = 3;
const PER_TARGET = 3;
const CONTEXT_WORDS = 8;

const clean = (value: string) =>
  ` ${value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()} `;

/** Words people would write when they mean this page: its title without the
 *  site name, and its address in words. Two words or more, so "home" and
 *  "blog" don't match everything. */
export function phrasesFor(title: string, url: string): string[] {
  const head = title.split(/\s[-|–—·]\s/)[0] ?? title;
  const slug = pageKey(url)?.split("/").pop()?.replaceAll("-", " ") ?? "";
  const phrases = new Set<string>();
  for (const raw of [head, slug]) {
    const phrase = clean(raw).trim();
    const words = phrase === "" ? 0 : phrase.split(" ").length;
    if (words >= 2 && words <= 8) phrases.add(phrase);
  }
  return [...phrases];
}

export function findLinkOpportunities(input: {
  nodes: GraphNode[];
  edges: GraphEdge[];
  pages: TextPage[];
  limit: number;
}): LinkOpportunity[] {
  const { nodes, edges, pages, limit } = input;
  const linked = new Set(
    edges.map((e) => `${pageKey(e.from)}>${pageKey(e.to)}`),
  );
  const normalized = pages.map((page) => ({
    url: page.url,
    text: clean(page.text),
  }));
  const nodeOf = new Map(nodes.map((n) => [pageKey(n.url) ?? n.url, n]));
  // Strongest pages first: a link from a page many others link to passes more.
  const sources = [...normalized].map((p) => ({
    ...p,
    strength: nodeOf.get(pageKey(p.url) ?? "")?.inbound ?? 0,
  }));
  sources.sort((a, b) => b.strength - a.strength);

  const targets = nodes.filter(
    (n) => n.role !== "home" && n.inbound < FEW_LINKS,
  );
  targets.sort((a, b) => a.inbound - b.inbound);

  const found: LinkOpportunity[] = [];
  for (const target of targets) {
    const phrases = phrasesFor(target.title, target.url);
    const targetKey = pageKey(target.url);
    let count = 0;
    for (const source of sources) {
      const sourceKey = pageKey(source.url);
      if (count >= PER_TARGET || found.length >= limit) break;
      if (sourceKey === targetKey || linked.has(`${sourceKey}>${targetKey}`)) {
        continue;
      }
      for (const phrase of phrases) {
        const at = source.text.indexOf(` ${phrase} `);
        if (at < 0) continue;
        const before = source.text.slice(0, at).trim().split(" ");
        const after = source.text
          .slice(at + phrase.length + 2)
          .trim()
          .split(" ");
        found.push({
          to: target.url,
          toTitle: target.title,
          from: source.url,
          fromTitle: nodeOf.get(sourceKey ?? "")?.title ?? source.url,
          anchor: phrase,
          context: [
            ...before.slice(-CONTEXT_WORDS),
            phrase,
            ...after.slice(0, CONTEXT_WORDS),
          ].join(" "),
          reason: target.inbound === 0 ? "orphan" : "few_links",
        });
        count += 1;
        break;
      }
    }
    if (found.length >= limit) break;
  }
  return found;
}
