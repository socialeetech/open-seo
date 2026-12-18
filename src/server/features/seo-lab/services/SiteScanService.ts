import { ProjectRepository } from "@/server/features/projects/repositories/ProjectRepository";
import { KeywordDemandRepository } from "@/server/features/seo-lab/repositories/KeywordDemandRepository";
import { WordpressRepository } from "@/server/features/seo-lab/repositories/WordpressRepository";
import {
  accessFor,
  AI_CRAWLERS,
  PAGE_CHECKS,
  parseRobots,
  runPageChecks,
} from "@/server/features/seo-lab/services/aeoChecks";
import { readContent } from "@/server/features/seo-lab/services/pageContent";
import {
  extractPageDetails,
  yoastHeadSchema,
} from "@/server/features/seo-lab/services/pageDetails";
import {
  fetchType,
  TYPES,
  type WpItem,
} from "@/server/features/seo-lab/services/wordpressApi";
import { htmlToText } from "@/server/features/seo-lab/services/wordpressDiff";
import { AppError } from "@/server/lib/errors";
import { pageKey } from "@/shared/page-key";
import type { SiteInputs } from "@/shared/seo-tasks/types";
import { buildLinkGraph } from "@/shared/site-map/linkGraph";

// Reads the whole site from WordPress's public content, once per request, and
// answers two questions from it: how do the pages link to each other, and are
// they built so answer engines can use them. Nothing is stored.

const MAX_PAGES = 400;
const PROBE_TIMEOUT_MS = 8_000;
const BOT_AGENTS = [
  "Mozilla/5.0 (compatible; OAI-SearchBot/1.3; +https://openai.com/searchbot)",
  "Mozilla/5.0 (compatible; Claude-SearchBot/1.0)",
  "Mozilla/5.0 (compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)",
  "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
] as const;
const BASELINE_AGENT = "Mozilla/5.0 (compatible; OpenSEO-SiteCheck/1.0)";

function toPage(item: WpItem, type: string) {
  const html = item.content?.rendered ?? "";
  const yoast = yoastHeadSchema.safeParse(item.yoast_head_json);
  return {
    url: item.link,
    type,
    title: htmlToText(item.title?.rendered ?? "") || item.link,
    content: readContent(html, item.link),
    details: extractPageDetails({
      html,
      pageUrl: item.link,
      publishedAt: item.date,
      yoast: yoast.success ? yoast.data : undefined,
    }),
  };
}

async function loadSite(projectId: string) {
  const source = await WordpressRepository.getSource(projectId);
  if (!source) {
    throw new AppError(
      "NOT_FOUND",
      "Connect the WordPress site in SEO Lab first.",
    );
  }
  const pages: ReturnType<typeof toPage>[] = [];
  let capped = false;
  for (const type of TYPES) {
    const budget = MAX_PAGES - pages.length;
    if (budget <= 0) {
      capped = true;
      break;
    }
    const fetched = await fetchType(source.siteUrl, type, null, budget);
    capped ||= fetched.capped;
    pages.push(...fetched.items.map((item) => toPage(item, type)));
  }
  return { origin: source.siteUrl, pages, capped };
}

async function getLinkMap(projectId: string) {
  const site = await loadSite(projectId);
  const { nodes, edges } = buildLinkGraph(
    site.pages.map((p) => ({
      url: p.url,
      title: p.title,
      links: p.content.links,
    })),
  );
  return {
    siteUrl: site.origin,
    capped: site.capped,
    nodes,
    edges,
    // Matching needs the words; the browser does it, off the Worker's budget.
    texts: site.pages.map((p) => ({ url: p.url, text: p.content.text })),
  };
}

/**
 * The researched keywords that have monthly searches, and what the site's pages
 * say. The browser matches them (shared/content-gaps), off the Worker's budget.
 */
async function getContentGapData(projectId: string) {
  const [site, rows] = await Promise.all([
    loadSite(projectId),
    KeywordDemandRepository.listWithVolume(projectId),
  ]);
  // The same keyword can be saved for more than one market. Keep the biggest.
  const best = new Map<string, DemandRow>();
  for (const row of rows) {
    const volume = row.volume ?? 0;
    const key = row.keyword.toLowerCase();
    if (volume > (best.get(key)?.volume ?? 0)) {
      best.set(key, { ...row, volume });
    }
  }
  return {
    siteUrl: site.origin,
    capped: site.capped,
    keywords: [...best.values()],
    pages: site.pages.map((p) => ({
      url: p.url,
      title: p.title,
      head: [
        p.title,
        new URL(p.url).pathname.replace(/[-_/]+/g, " "),
        ...(p.details?.headings ?? []).map((h) => h.text),
      ].join(" "),
      text: p.content.text,
    })),
  };
}

type DemandRow = {
  keyword: string;
  volume: number;
  difficulty: number | null;
  cpc: number | null;
  intent: string | null;
};

async function probe(url: string, agent: string) {
  try {
    const response = await fetch(url, {
      headers: { "user-agent": agent },
      redirect: "follow",
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
    const text = response.ok ? await response.text() : null;
    if (!response.ok) void response.body?.cancel().catch(() => {});
    return { status: response.status, text };
  } catch {
    return { status: null, text: null };
  }
}

type IndexNowState =
  | "not_set_up"
  | "found"
  | "missing"
  | "wrong"
  | "unreachable";

async function checkIndexNow(
  projectId: string,
  origin: string,
): Promise<IndexNowState> {
  const key = (await ProjectRepository.getProjectById(projectId))?.indexnowKey;
  if (!key) return "not_set_up";
  const result = await probe(`${origin}/${key}.txt`, BASELINE_AGENT);
  if (result.status === null) return "unreachable";
  if (result.status === 404 || result.status === 410) return "missing";
  return result.text?.trim() === key ? "found" : "wrong";
}

async function siteLevel(projectId: string, origin: string) {
  const [robots, llms, sitemapIndex, sitemap, indexnow, ...bots] =
    await Promise.all([
      probe(`${origin}/robots.txt`, BASELINE_AGENT),
      probe(`${origin}/llms.txt`, BASELINE_AGENT),
      probe(`${origin}/sitemap_index.xml`, BASELINE_AGENT),
      probe(`${origin}/sitemap.xml`, BASELINE_AGENT),
      checkIndexNow(projectId, origin),
      probe(`${origin}/`, BASELINE_AGENT),
      ...BOT_AGENTS.map((agent) => probe(`${origin}/`, agent)),
    ]);
  const [baseline, ...botResults] = bots;
  const groups = robots.text ? parseRobots(robots.text) : [];
  const declared = (robots.text ?? "")
    .split(/\r?\n/)
    .filter((line) => /^sitemap:/i.test(line.trim()))
    .map((line) => line.slice(line.indexOf(":") + 1).trim());
  return {
    robotsFound: robots.status === 200,
    crawlers: AI_CRAWLERS.map((crawler) => ({
      ...crawler,
      access: accessFor(groups, crawler.agent),
    })),
    sitemaps: declared,
    sitemapReachable: sitemapIndex.status === 200 || sitemap.status === 200,
    llmsTxt: llms.status === 200,
    // The same address with a bot's name on it. It can't prove the real
    // crawler gets in (firewalls also check IP addresses), only that the name
    // alone isn't what keeps it out.
    botProbe: BOT_AGENTS.map((agent, i) => ({
      agent: /compatible; ([^/;]+)/.exec(agent)?.[1] ?? agent,
      status: botResults[i]?.status ?? null,
    })),
    baselineStatus: baseline?.status ?? null,
    indexnow,
  };
}

async function getAeoReadiness(projectId: string) {
  const site = await loadSite(projectId);
  const { nodes } = buildLinkGraph(
    site.pages.map((p) => ({
      url: p.url,
      title: p.title,
      links: p.content.links,
    })),
  );
  const inbound = new Map(nodes.map((n) => [n.url, n.inbound]));
  const pages = site.pages.map((page) => {
    const checks = runPageChecks({
      content: page.content,
      details: page.details,
      inbound: inbound.get(page.url) ?? 0,
    });
    const passed = Object.values(checks).filter(Boolean).length;
    return {
      url: page.url,
      title: page.title,
      type: page.type,
      words: page.content.words,
      checks,
      passed,
    };
  });
  return {
    siteUrl: site.origin,
    capped: site.capped,
    checkDefinitions: PAGE_CHECKS,
    pages,
    site: await siteLevel(projectId, site.origin),
  };
}

// Enough of each page to match topics against, kept small so the answer stays
// well under what a Worker response should carry.
const TASK_TEXT_CHARS = 3_000;

/**
 * Everything the rank-task generators read from the site: each page's tags,
 * headings and opening text, who links to whom, and the site-level checks.
 * The browser turns it into tasks, off the Worker's CPU budget.
 */
async function getSiteInputs(projectId: string): Promise<SiteInputs> {
  const [site, stored] = await Promise.all([
    loadSite(projectId),
    WordpressRepository.listAllPages(projectId),
  ]);
  const { nodes, edges } = buildLinkGraph(
    site.pages.map((p) => ({
      url: p.url,
      title: p.title,
      links: p.content.links,
    })),
  );
  const graph = new Map(nodes.map((n) => [n.url, n]));
  const meta = new Map(
    stored.map((row) => [pageKey(row.url) ?? row.url, row] as const),
  );
  const pages = site.pages.map((p) => {
    const headings = p.details?.headings ?? [];
    const node = graph.get(p.url);
    const saved = meta.get(pageKey(p.url) ?? p.url);
    return {
      url: p.url,
      title: p.title,
      type: p.type,
      words: p.content.words,
      metaTitle: saved?.metaTitle ?? null,
      metaDescription: saved?.metaDescription ?? null,
      h1: headings.filter((h) => h.level === 1).length,
      h2: headings.filter((h) => h.level === 2).length,
      headings: headings.map((h) => h.text),
      robots: p.details?.robots ?? null,
      canonical: p.details?.canonical ?? null,
      schemaTypes: p.details?.schemaTypes ?? [],
      imageCount: p.details?.imageCount ?? 0,
      imagesMissingAlt: p.details?.imagesMissingAlt ?? 0,
      questionHeadings: p.content.questionHeadings,
      text: p.content.text.slice(0, TASK_TEXT_CHARS),
      inbound: node?.inbound ?? 0,
      outbound: node?.outbound ?? 0,
      role: node?.role ?? "standalone",
      modifiedAt: saved?.modifiedAt ?? null,
    };
  });
  const level = await siteLevel(projectId, site.origin);
  return {
    siteUrl: site.origin,
    capped: site.capped,
    pages,
    edges: edges.map((e) => ({ from: e.from, to: e.to })),
    site: {
      robotsFound: level.robotsFound,
      crawlers: level.crawlers,
      sitemaps: level.sitemaps,
      sitemapReachable: level.sitemapReachable,
      indexnow: level.indexnow,
    },
  };
}

export const SiteScanService = {
  getLinkMap,
  getAeoReadiness,
  getContentGapData,
  getSiteInputs,
};
