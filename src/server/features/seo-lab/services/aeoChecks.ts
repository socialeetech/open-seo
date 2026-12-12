import type { PageContent } from "@/server/features/seo-lab/services/pageContent";
import type { PageDetails } from "@/server/features/seo-lab/services/pageDetails";

// Whether a page is built the way answer engines and AI assistants can use it.
// Each check says how well it's backed: "documented" means a search or AI
// company's own guidance says it, "practice" means it is widely recommended
// and no engine has confirmed it. None of these is a ranking factor with a
// known weight.

export const PAGE_CHECKS = [
  {
    id: "indexable",
    label: "Can be indexed",
    why: "A page set to noindex can't be found or cited.",
    evidence: "documented",
  },
  {
    id: "typed_schema",
    label: "Has structured data for its type",
    why: "Article, Product, FAQ or How-to markup tells engines what the page is. Google says it isn't needed for AI features, so treat it as helpful, not required.",
    evidence: "documented",
  },
  {
    id: "named_author",
    label: "Names who wrote it",
    why: "Google's guidance asks readers to be able to tell who created the content.",
    evidence: "documented",
  },
  {
    id: "dated",
    label: "Shows when it was published",
    why: "Freshness matters for questions that change; an undated page can't prove it is current.",
    evidence: "practice",
  },
  {
    id: "question_headings",
    label: "Has headings phrased as questions",
    why: "Matches how people ask assistants, and gives each answer a clear start.",
    evidence: "practice",
  },
  {
    id: "short_opening",
    label: "Opens with a short paragraph (60 words or fewer)",
    why: "A short direct opening is easy to quote.",
    evidence: "practice",
  },
  {
    id: "lists_or_tables",
    label: "Uses lists or tables",
    why: "Steps, comparisons and specs are easier to lift cleanly in a list or table.",
    evidence: "practice",
  },
  {
    id: "linked_to",
    label: "Another page links to it",
    why: "Pages nothing links to are hard for crawlers to reach and give no context about the topic.",
    evidence: "documented",
  },
  {
    id: "image_alt",
    label: "Images have alt text",
    why: "Alt text is how a text-reading system understands a picture.",
    evidence: "documented",
  },
] as const;
export type PageCheckId = (typeof PAGE_CHECKS)[number]["id"];

const CONTENT_SCHEMA = new Set([
  "Article",
  "BlogPosting",
  "NewsArticle",
  "Product",
  "FAQPage",
  "HowTo",
  "Recipe",
  "Course",
  "Event",
  "LocalBusiness",
  "SoftwareApplication",
]);

export function runPageChecks(input: {
  content: PageContent;
  details: PageDetails;
  inbound: number;
}): Record<PageCheckId, boolean> {
  const { content, details, inbound } = input;
  return {
    indexable: !details.robots?.includes("noindex"),
    typed_schema: details.schemaTypes.some((t) => CONTENT_SCHEMA.has(t)),
    named_author: details.schemaTypes.includes("Person"),
    dated: details.publishedAt !== null,
    question_headings: content.questionHeadings > 0 || content.hasFaqHeading,
    short_opening:
      content.firstParagraphWords > 0 && content.firstParagraphWords <= 60,
    lists_or_tables: content.lists + content.tables > 0,
    linked_to: inbound > 0,
    image_alt: details.imagesMissingAlt === 0,
  };
}

// ---- robots.txt -----------------------------------------------------------

export type CrawlerUse = "search" | "user" | "training";

// Names and roles from each company's own crawler documentation.
export const AI_CRAWLERS = [
  {
    agent: "OAI-SearchBot",
    owner: "OpenAI",
    use: "search",
    note: "Decides whether you appear in ChatGPT search answers.",
  },
  {
    agent: "GPTBot",
    owner: "OpenAI",
    use: "training",
    note: "Model training only. Blocking it doesn't hide you from ChatGPT search.",
  },
  {
    agent: "ChatGPT-User",
    owner: "OpenAI",
    use: "user",
    note: "Fetches a page when a person asks. OpenAI says robots.txt may not apply.",
  },
  {
    agent: "Claude-SearchBot",
    owner: "Anthropic",
    use: "search",
    note: "Indexes content for Claude's search. Anthropic says blocking it may reduce your visibility.",
  },
  {
    agent: "Claude-User",
    owner: "Anthropic",
    use: "user",
    note: "Fetches a page when a person asks Claude about it.",
  },
  {
    agent: "ClaudeBot",
    owner: "Anthropic",
    use: "training",
    note: "Model training only.",
  },
  {
    agent: "PerplexityBot",
    owner: "Perplexity",
    use: "search",
    note: "Indexes pages for Perplexity answers.",
  },
  {
    agent: "Perplexity-User",
    owner: "Perplexity",
    use: "user",
    note: "Perplexity says it generally ignores robots.txt for user requests.",
  },
  {
    agent: "Googlebot",
    owner: "Google",
    use: "search",
    note: "Also gates AI Overviews and AI Mode.",
  },
  {
    agent: "Bingbot",
    owner: "Microsoft",
    use: "search",
    note: "Feeds Bing and Copilot.",
  },
  {
    agent: "Google-Extended",
    owner: "Google",
    use: "training",
    note: "A control token for Gemini. It doesn't affect Google Search.",
  },
  {
    agent: "Applebot-Extended",
    owner: "Apple",
    use: "training",
    note: "Opt-out for Apple's AI training.",
  },
  {
    agent: "CCBot",
    owner: "Common Crawl",
    use: "training",
    note: "Open dataset many AI labs train on.",
  },
] as const satisfies readonly {
  agent: string;
  owner: string;
  use: CrawlerUse;
  note: string;
}[];

type Group = { agents: string[]; disallow: string[]; allow: string[] };

export function parseRobots(text: string): Group[] {
  const groups: Group[] = [];
  let current: Group | null = null;
  let collecting = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    const at = line.indexOf(":");
    if (at < 0) continue;
    const field = line.slice(0, at).trim().toLowerCase();
    const value = line.slice(at + 1).trim();
    if (field === "user-agent") {
      if (!collecting || !current) {
        current = { agents: [], disallow: [], allow: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      collecting = true;
      continue;
    }
    collecting = false;
    if (!current) continue;
    if (field === "disallow") current.disallow.push(value);
    if (field === "allow") current.allow.push(value);
  }
  return groups;
}

export type CrawlerAccess = "allowed" | "blocked" | "partly";

/** What robots.txt says to this crawler: its own group if it has one,
 *  otherwise the "*" group. Longest-match rules between Allow and Disallow
 *  aren't resolved: a group that blocks "/" and allows "/" counts as allowed. */
export function accessFor(groups: Group[], agent: string): CrawlerAccess {
  const name = agent.toLowerCase();
  const group =
    groups.find((g) => g.agents.includes(name)) ??
    groups.find((g) => g.agents.includes("*"));
  if (!group) return "allowed";
  const blocksAll = group.disallow.some((d) => d === "/");
  if (blocksAll && !group.allow.some((a) => a === "/")) return "blocked";
  return group.disallow.some((d) => d !== "" && d !== "/")
    ? "partly"
    : "allowed";
}
