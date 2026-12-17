import { sort } from "remeda";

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

/**
 * on_topic: about what this site is about.
 * learner: the searcher wants to study or get a job, not buy (course, internship).
 * unrelated: most of its words never appear on the site, so it's a different business.
 */
export type GapRelevance = "on_topic" | "learner" | "unrelated";

/** Where the searcher is: ready to hire (bottom), comparing (middle), or learning (top). */
export type GapFunnel = "bottom" | "middle" | "top";

export type GapRow = DemandKeyword & {
  status: GapStatus;
  funnel: GapFunnel;
  relevance: GapRelevance;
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
/** Words that mean the searcher wants to learn or get hired, not to hire. */
const LEARNER_WORDS = new Set([
  "course",
  "certification",
  "certificate",
  "internship",
  "institute",
  "syllabus",
  "salary",
  "job",
  "fresher",
  "tutorial",
  "pdf",
  "book",
  "freelancer",
  "executive",
  "wish",
  "template",
  "image",
  "meaning",
]);
/** Question and comparison words that say nothing about the topic. */
const FILLER_WORDS = new Set([
  "what",
  "how",
  "why",
  "who",
  "when",
  "which",
  "it",
  "do",
  "does",
  "can",
  "best",
  "top",
  "before",
  "after",
  "over",
  "vs",
]);
const BOTTOM_WORDS = new Set([
  "agency",
  "company",
  "service",
  "consultant",
  "consultancy",
  "freelancer",
  "pricing",
  "price",
  "cost",
  "hire",
  "quote",
  "package",
  "provider",
  "expert",
  "specialist",
  "outsource",
  "manager",
]);
const BOTTOM_PHRASES = ["near me", "in india", "work with", "get started"];
const MIDDLE_WORDS = new Set([
  "best",
  "top",
  "vs",
  "versus",
  "alternative",
  "compare",
  "comparison",
  "review",
  "tool",
  "software",
  "platform",
  "calculator",
  "strategy",
  "checklist",
  "framework",
  "benchmark",
  "roi",
  "audit",
]);
const MIDDLE_PHRASES = [
  "how to choose",
  "how to",
  "case study",
  "which is better",
];
const LEARNER_PHRASES = ["full form", "digital garage"];
/** A topic word must open at least this many pages (or 1% of the site). */
const MIN_PAGES_FOR_TOPIC = 3;
const ON_TOPIC_SHARE = 0.6;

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

/** Words the site is clearly about: the ones in the headings of several pages. */
function topicWords(indexed: Indexed[]): Set<string> {
  const counts = new Map<string, number>();
  for (const entry of indexed) {
    for (const word of entry.head)
      counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  // On a small site every heading word is part of the topic.
  const min =
    indexed.length < 30
      ? 1
      : Math.max(MIN_PAGES_FOR_TOPIC, Math.ceil(indexed.length * 0.01));
  return new Set(
    [...counts].flatMap(([word, count]) => (count >= min ? [word] : [])),
  );
}

function relevanceOf(
  keyword: string,
  words: string[],
  topic: Set<string>,
): GapRelevance {
  const learner =
    words.some((w) => LEARNER_WORDS.has(w)) ||
    LEARNER_PHRASES.some((p) => keyword.toLowerCase().includes(p));
  // "course" and "internship" say who is searching, not what the topic is.
  const core = words.filter(
    (w) => !LEARNER_WORDS.has(w) && !FILLER_WORDS.has(w),
  );
  if (core.length === 0) return learner ? "learner" : "on_topic";
  const inTopic = core.filter((w) => topic.has(w)).length;
  // One shared everyday word ("test", "point", "floor") is not a topic, so a
  // keyword of two or more words needs at least two of its words on the site.
  if (
    inTopic / core.length < ON_TOPIC_SHARE ||
    (core.length > 1 && inTopic < 2)
  ) {
    return "unrelated";
  }
  return learner ? "learner" : "on_topic";
}

/**
 * Bottom: wants to buy or hire. Middle: weighing options or solving a problem.
 * Top: learning what something is. Transactional intent from keyword research
 * counts as bottom, commercial as middle, when the words don't say.
 */
export function funnelOf(keyword: string, intent: string | null): GapFunnel {
  const lower = keyword.toLowerCase();
  const words = tokens(keyword);
  const hasBottomPlace =
    words.some((w) => BOTTOM_WORDS.has(w)) ||
    BOTTOM_PHRASES.some((p) => lower.includes(p));
  const asksWhat = /^(what|why|who)\b/.test(lower) || lower.includes("meaning");
  if (hasBottomPlace && !asksWhat) return "bottom";
  if (
    words.some((w) => MIDDLE_WORDS.has(w)) ||
    MIDDLE_PHRASES.some((p) => lower.includes(p))
  ) {
    return "middle";
  }
  if (intent === "transactional") return "bottom";
  if (intent === "commercial") return "middle";
  return "top";
}

/** Page titles arrive HTML-escaped from WordPress ("&#038;"). */
export function decodeEntities(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) =>
      String.fromCodePoint(Number.parseInt(n, 16)),
    )
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#039;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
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
  const topic = topicWords(indexed);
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
    const page = best
      ? { url: best.page.url, title: decodeEntities(best.page.title) }
      : null;
    return {
      ...keyword,
      status,
      funnel: funnelOf(keyword.keyword, keyword.intent),
      relevance: relevanceOf(keyword.keyword, words, topic),
      page: status === "gap" && bestAll < NEARBY_OVERLAP ? null : page,
      overlap: bestAll,
      advice: adviceFor(status, keyword, page, bestAll),
    };
  });
  // Open work first, bottom of the funnel before the middle, then the top.
  // Inside a stage, a missing page outranks a weak one, then bigger demand.
  const status: Record<GapStatus, number> = { gap: 0, weak: 1, covered: 2 };
  const stage: Record<GapFunnel, number> = { bottom: 0, middle: 1, top: 2 };
  return sort(
    rows,
    (a, b) =>
      Number(a.status === "covered") - Number(b.status === "covered") ||
      stage[a.funnel] - stage[b.funnel] ||
      status[a.status] - status[b.status] ||
      b.volume - a.volume,
  );
}

export function summarizeGaps(allRows: GapRow[]) {
  const rows = allRows.filter((r) => r.relevance === "on_topic");
  const volume = (status: GapStatus) =>
    rows
      .filter((r) => r.status === status)
      .reduce((sum, r) => sum + r.volume, 0);
  return {
    gap: rows.filter((r) => r.status === "gap").length,
    weak: rows.filter((r) => r.status === "weak").length,
    covered: rows.filter((r) => r.status === "covered").length,
    hidden: allRows.length - rows.length,
    gapVolume: volume("gap"),
    weakVolume: volume("weak"),
  };
}
