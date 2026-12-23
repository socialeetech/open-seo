import { sort } from "remeda";

// The questions people put to ChatGPT, Perplexity, Gemini and Copilot are the
// same ones they type into Google and Bing. So the searches the site already
// gets (questions, "best" lists, comparisons) are the answers worth winning,
// and the page that ranks for each says what to change. No credits are spent.

export type TargetKind = "question" | "best-of" | "comparison";
export type TargetState = "no_page" | "not_ranking" | "weak_answer" | "winning";

export type QueryInput = {
  query: string;
  page: string | null;
  clicks: number;
  impressions: number;
  position: number | null;
  source: "google" | "bing";
};

/** Page checks as the AI readiness scan reports them; null when not scanned. */
export type PageChecks = Record<string, boolean> | null;

export type AnswerTarget = {
  prompt: string;
  kind: TargetKind;
  impressions: number;
  clicks: number;
  position: number | null;
  seenOn: Array<"google" | "bing">;
  page: string | null;
  state: TargetState;
  fixes: string[];
  /** Places beyond the site's own page that AI tools read for this kind of question. */
  publishOn: string[];
  priority: number;
};

const QUESTION =
  /^(how|what|why|which|when|where|who|can|does|do|is|are|should|will)\b/;
const BEST_OF = /\b(best|top|famous|popular|list of|brands?)\b/;
const COMPARISON =
  /(\bvs\b|\bversus\b|difference between|\bcompare\b|alternatives?\b)/;

export function classify(query: string): TargetKind | null {
  const q = query.toLowerCase().trim();
  if (COMPARISON.test(q)) return "comparison";
  if (QUESTION.test(q) || q.includes("?")) return "question";
  if (BEST_OF.test(q)) return "best-of";
  return null;
}

/** One address per page, so www, trailing slashes and tracking tails match. */
export function pageKey(url: string): string {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    return `${host}${parsed.pathname.replace(/\/+$/, "")}`;
  } catch {
    return url.toLowerCase();
  }
}

const FIX_TEXT: Array<{ check: string; fix: (prompt: string) => string }> = [
  {
    check: "indexable",
    fix: () => "Remove noindex: a page that can't be indexed can't be cited.",
  },
  {
    check: "short_opening",
    fix: () => "Answer the question in the first 60 words, then explain.",
  },
  {
    check: "question_headings",
    fix: (p) => `Add a heading phrased as the question: "${p}".`,
  },
  {
    check: "lists_or_tables",
    fix: () => "Add a list or table for the steps, options or comparison.",
  },
  {
    check: "dated",
    fix: () => "Show when the page was published and last updated.",
  },
  {
    check: "named_author",
    fix: () => "Name who wrote it, with Person markup.",
  },
  {
    check: "linked_to",
    fix: () => "Link to this page from related pages and posts.",
  },
  {
    check: "typed_schema",
    fix: () => "Add FAQPage or Article markup for the page's type.",
  },
];

function failingFixes(prompt: string, checks: PageChecks): string[] {
  if (!checks) return [];
  return FIX_TEXT.filter(
    (item) => item.check in checks && !checks[item.check],
  ).map((item) => item.fix(prompt));
}

// Studies of millions of AI citations agree on the pattern but not the
// numbers: a question that names the brand is answered from its own site,
// while "best" and comparison questions are answered from other people's
// lists, threads and videos. So the own page is only part of the work.
const PUBLISH_ON: Record<TargetKind, string[]> = {
  question: [
    "A short video that answers it, titled with the question (YouTube is among the most cited sources in Google's AI answers).",
    "A real answer on Reddit or Quora where people ask it.",
  ],
  "best-of": [
    "Get into the roundups and 'best of' lists that already rank for it. AI tools quote those far more than a brand's own page for 'best' questions.",
    "Take part in the Reddit threads that rank for it. Perplexity and Google's AI answers lean on them.",
    "A YouTube comparison or review that names you.",
  ],
  comparison: [
    "A comparison page on the site that sets out both sides fairly, with a table.",
    "Reddit threads and YouTube comparisons that rank for it.",
    "Review sites buyers use in the category (G2, Trustpilot, marketplace reviews).",
  ],
};

/** What each AI tool leans on, from published citation studies. Patterns hold;
 *  exact shares differ between studies, so none are quoted here. */
export const ENGINE_LEANS = [
  {
    engine: "ChatGPT",
    leans:
      "Wikipedia, established editorial sites and roundup lists; the brand's own site when the question names the brand. Reads Bing's index for search.",
  },
  {
    engine: "Perplexity",
    leans:
      "Reddit and other community threads, plus 'best tools' lists and expert pages.",
  },
  {
    engine: "Google AI Overviews and AI Mode",
    leans:
      "YouTube and Reddit, Wikipedia and official sources, drawn from pages that already rank in Google.",
  },
  {
    engine: "Copilot",
    leans: "Bing's index, so Bing Webmaster and IndexNow matter most.",
  },
] as const;

const MIN_IMPRESSIONS = { google: 20, bing: 10 } as const;

type Merged = {
  prompt: string;
  kind: TargetKind;
  impressions: number;
  clicks: number;
  position: number | null;
  page: string | null;
  seenOn: Array<"google" | "bing">;
};

function merge(rows: QueryInput[]): Merged[] {
  const byQuery = new Map<string, Merged>();
  for (const row of rows) {
    const kind = classify(row.query);
    if (!kind || row.impressions < MIN_IMPRESSIONS[row.source]) continue;
    const key = row.query.toLowerCase().trim();
    const entry = byQuery.get(key) ?? {
      prompt: key,
      kind,
      impressions: 0,
      clicks: 0,
      position: null,
      page: null,
      seenOn: [],
    };
    entry.impressions += row.impressions;
    entry.clicks += row.clicks;
    if (!entry.seenOn.includes(row.source)) entry.seenOn.push(row.source);
    // Google names the page; keep its best-ranked row.
    if (row.source === "google" && row.page) {
      const better =
        entry.position === null || (row.position ?? 99) < entry.position;
      if (better || entry.page === null) {
        entry.page = row.page;
        entry.position = row.position;
      }
    } else if (entry.page === null && row.position !== null) {
      entry.position = row.position;
    }
    byQuery.set(key, entry);
  }
  return [...byQuery.values()];
}

const FACTOR = {
  no_page: 1,
  weak_answer: 0.8,
  not_ranking: 0.6,
  winning: 0,
} as const;

function stateOf(item: Merged, fixes: string[]): TargetState {
  if (item.page === null) return "no_page";
  if ((item.position ?? 99) > 10) return "not_ranking";
  return fixes.length > 0 || (item.position ?? 99) > 3
    ? "weak_answer"
    : "winning";
}

export function buildTargets(input: {
  rows: QueryInput[];
  checksByPage: Map<string, Record<string, boolean>> | null;
}): AnswerTarget[] {
  const targets = merge(input.rows).map((item) => {
    const checks = item.page
      ? (input.checksByPage?.get(pageKey(item.page)) ?? null)
      : null;
    const fixes = failingFixes(item.prompt, checks);
    const state = stateOf(item, fixes);
    const priority = Math.round(
      Math.min(95, 25 + Math.sqrt(item.impressions) * 3 * FACTOR[state]),
    );
    return {
      ...item,
      state,
      fixes,
      publishOn: PUBLISH_ON[item.kind],
      priority: state === "winning" ? 0 : priority,
    };
  });
  return sort(
    targets,
    (a, b) => b.priority - a.priority || b.impressions - a.impressions,
  );
}

export type CrawlerRow = {
  agent: string;
  owner: string;
  use: string;
  access: string;
};

/** Site-wide reasons an AI tool could not use any page, shown before page work. */
export function siteBlockers(site: {
  crawlers: CrawlerRow[];
  indexnow: string;
  sitemapReachable: boolean;
}): string[] {
  const out: string[] = [];
  for (const crawler of site.crawlers) {
    if (crawler.use === "training" || crawler.access === "allowed") continue;
    out.push(
      `robots.txt ${crawler.access === "blocked" ? "blocks" : "partly blocks"} ${crawler.agent} (${crawler.owner}), which ${crawler.use === "search" ? "feeds its answers" : "fetches pages when a person asks"}.`,
    );
  }
  if (site.indexnow === "missing" || site.indexnow === "wrong") {
    out.push(
      "The IndexNow key file isn't right, so Bing (which ChatGPT search and Copilot lean on) isn't told about changes.",
    );
  }
  if (!site.sitemapReachable)
    out.push(
      "No sitemap was found, so crawlers have to discover pages by following links.",
    );
  return out;
}

export type Demand = { queries: number; impressions: number; clicks: number };

/** How much search demand there is for answer-style questions, so two periods
 *  can be compared. This is the pool AI tools draw their questions from. */
export function answerDemand(
  rows: Array<{ query: string; impressions: number; clicks: number }>,
): Demand {
  const seen = new Set<string>();
  const total: Demand = { queries: 0, impressions: 0, clicks: 0 };
  for (const row of rows) {
    if (!classify(row.query)) continue;
    seen.add(row.query.toLowerCase().trim());
    total.impressions += row.impressions;
    total.clicks += row.clicks;
  }
  total.queries = seen.size;
  return total;
}
