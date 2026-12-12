// Which keywords people search for that the site has no page for. Demand
// comes from keyword research already saved in the project (search volume per
// month). Coverage comes from the site's own pages. Nothing here calls an API,
// and the matching runs in the browser so it doesn't use the Worker's budget.

export type DemandKeyword = {
  keyword: string;
  volume: number;
  difficulty: number | null;
  cpc: number | null;
  intent: string | null;
};

export type GapPage = {
  url: string;
  title: string;
  /** Title, address words and headings: what the page says it is about. */
  head: string;
  /** The body's opening words. */
  text: string;
};

export type GapStatus = "gap" | "weak" | "covered";

export type GapRow = DemandKeyword & {
  status: GapStatus;
  /** The page that covers it, or the closest page when there's a gap. */
  page: { url: string; title: string } | null;
  /** Share of the keyword's words found on that page, 0 to 1. */
  overlap: number;
  advice: string;
};

const STOP = new Set([
  "a",
  "an",
  "the",
  "in",
  "of",
  "for",
  "to",
  "and",
  "or",
  "on",
  "at",
  "near",
  "me",
  "is",
  "are",
  "with",
  "by",
]);
const NEARBY_OVERLAP = 0.5;

function stem(word: string): string {
  if (word.length > 4 && word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss"))
    return word.slice(0, -1);
  return word;
}

export function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map(stem);
}

type Indexed = { page: GapPage; head: Set<string>; all: Set<string> };

function indexPages(pages: GapPage[]): Indexed[] {
  return pages.map((page) => {
    const head = new Set(tokens(page.head));
    return {
      page,
      head,
      all: new Set([...head, ...tokens(page.text)]),
    };
  });
}

function share(words: string[], set: Set<string>): number {
  if (words.length === 0) return 0;
  return words.filter((w) => set.has(w)).length / words.length;
}

function adviceFor(
  status: GapStatus,
  keyword: DemandKeyword,
  page: GapRow["page"],
  overlap: number,
): string {
  if (status === "covered") return "A page is built around this.";
  const kind =
    keyword.intent === "transactional" || keyword.intent === "commercial"
      ? "a service or landing page"
      : keyword.intent === "navigational"
        ? "a page that answers who or where"
        : "a guide that answers the question in full";
  if (status === "weak") {
    return `Only mentioned in passing${page ? ` on "${page.title}"` : ""}. Give it its own heading, or write ${kind}.`;
  }
  return overlap >= NEARBY_OVERLAP && page
    ? `No page is about this. "${page.title}" is closest, so extend it or write ${kind} and link the two.`
    : `Nothing on the site covers this. Write ${kind}.`;
}

export function findGaps(
  keywords: DemandKeyword[],
  pages: GapPage[],
): GapRow[] {
  const indexed = indexPages(pages);
  const rows = keywords.map((keyword): GapRow => {
    const words = [...new Set(tokens(keyword.keyword))];
    let best: Indexed | null = null;
    let bestHead = 0;
    let bestAll = 0;
    for (const entry of indexed) {
      const inHead = share(words, entry.head);
      const inAll = share(words, entry.all);
      if (inHead > bestHead || (inHead === bestHead && inAll > bestAll)) {
        best = entry;
        bestHead = inHead;
        bestAll = inAll;
      }
    }
    let status: GapStatus = "gap";
    if (words.length === 0) status = "covered";
    else if (bestHead === 1) status = "covered";
    else if (bestAll === 1) status = "weak";
    const page = best ? { url: best.page.url, title: best.page.title } : null;
    return {
      ...keyword,
      status,
      page: status === "gap" && bestAll < NEARBY_OVERLAP ? null : page,
      overlap: bestAll,
      advice: adviceFor(status, keyword, page, bestAll),
    };
  });
  const order: Record<GapStatus, number> = { gap: 0, weak: 1, covered: 2 };
  rows.sort((a, b) => order[a.status] - order[b.status] || b.volume - a.volume);
  return rows;
}

export function summarizeGaps(rows: GapRow[]) {
  const volume = (status: GapStatus) =>
    rows
      .filter((r) => r.status === status)
      .reduce((sum, r) => sum + r.volume, 0);
  return {
    gap: rows.filter((r) => r.status === "gap").length,
    weak: rows.filter((r) => r.status === "weak").length,
    covered: rows.filter((r) => r.status === "covered").length,
    gapVolume: volume("gap"),
    weakVolume: volume("weak"),
  };
}
