import { pageKey } from "@/shared/page-key";

// How a site's pages link to each other, from the links written in their own
// content. Menus and footers are not in WordPress's content, so this shows the
// links an editor placed on purpose, which are the ones worth managing.

export type GraphPage = {
  url: string;
  title: string;
  links: { to: string; anchor: string }[];
};

/** hub: many pages link in and it links on. orphan: nothing links in.
 *  support: links up to a hub. dead_end: gets links but gives none.
 *  These are rules of thumb for reading a site, not Google categories. */
export type PageRole =
  | "home"
  | "hub"
  | "support"
  | "orphan"
  | "dead_end"
  | "standalone";

const HUB_MIN_INBOUND = 5;
const HUB_MIN_OUTBOUND = 3;
// On a site where every page carries "related" links, 5 inbound is common.
// A hub also has to sit in the top tenth of the site for inbound links.
const HUB_TOP_SHARE = 0.1;

export type GraphNode = {
  url: string;
  title: string;
  section: string;
  inbound: number;
  outbound: number;
  role: PageRole;
};
export type GraphEdge = { from: string; to: string; anchor: string };

function sectionOf(url: string): string {
  const path = pageKey(url)?.split("/").slice(1) ?? [];
  return path[0] && path.length > 1 ? path[0] : "(top level)";
}

export function buildLinkGraph(pages: GraphPage[]) {
  const byKey = new Map<string, GraphPage>();
  for (const page of pages) {
    const key = pageKey(page.url);
    if (key) byKey.set(key, page);
  }
  const edges: GraphEdge[] = [];
  const inboundFrom = new Map<string, Set<string>>();
  const outboundTo = new Map<string, Set<string>>();
  for (const page of pages) {
    const fromKey = pageKey(page.url);
    if (!fromKey) continue;
    for (const link of page.links) {
      const toKey = pageKey(link.to);
      const target = toKey ? byKey.get(toKey) : undefined;
      if (!toKey || !target || toKey === fromKey) continue;
      const seen = outboundTo.get(fromKey) ?? new Set<string>();
      // One edge per pair: three links to the same page are still one route.
      if (seen.has(toKey)) continue;
      seen.add(toKey);
      outboundTo.set(fromKey, seen);
      const incoming = inboundFrom.get(toKey) ?? new Set<string>();
      incoming.add(fromKey);
      inboundFrom.set(toKey, incoming);
      edges.push({ from: page.url, to: target.url, anchor: link.anchor });
    }
  }

  const counts = pages.map(
    (page) => inboundFrom.get(pageKey(page.url) ?? "")?.size ?? 0,
  );
  counts.sort((a, b) => b - a);
  const cutoff =
    counts[Math.max(Math.ceil(counts.length * HUB_TOP_SHARE) - 1, 0)] ?? 0;
  const hubInbound = Math.max(HUB_MIN_INBOUND, cutoff);
  const isHub = (key: string) =>
    (inboundFrom.get(key)?.size ?? 0) >= hubInbound &&
    (outboundTo.get(key)?.size ?? 0) >= HUB_MIN_OUTBOUND;

  const nodes: GraphNode[] = pages.flatMap((page) => {
    const key = pageKey(page.url);
    if (!key) return [];
    const inbound = inboundFrom.get(key)?.size ?? 0;
    const out = outboundTo.get(key) ?? new Set<string>();
    const isHome = key.indexOf("/") === key.length - 1 || !key.includes("/");
    let role: PageRole = "standalone";
    if (isHome) role = "home";
    else if (isHub(key)) role = "hub";
    else if (inbound === 0) role = "orphan";
    else if (out.size === 0) role = "dead_end";
    else if ([...out].some(isHub)) role = "support";
    return [
      {
        url: page.url,
        title: page.title,
        section: sectionOf(page.url),
        inbound,
        outbound: out.size,
        role,
      },
    ];
  });
  return { nodes, edges };
}
