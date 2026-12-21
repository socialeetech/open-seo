import { sortBy } from "remeda";
import {
  idFromPath,
  pageFromHtml,
} from "@/server/features/seo-lab/services/siteHtml";
import {
  fetchType,
  TYPES,
  type WpItem,
} from "@/server/features/seo-lab/services/wordpressApi";
import {
  isCrawlableUrl,
  normalizeAndValidateStartUrl,
} from "@/server/lib/audit/url-policy";
import { publicFetch } from "@/server/lib/public-fetch";
import { readBoundedText } from "@/server/lib/scrape";
import { AppError } from "@/server/lib/errors";

// Reads a whole site once, from WordPress's public REST API when it has one and
// from the site's own sitemap and pages when it doesn't (Shopify, Wix, a hand
// built site). Both come back as the same groups of WordPress-shaped items, so
// the edit log, Pages, page score and link map don't care which it was.

export type SiteGroup = { type: string; items: WpItem[] };
export type SiteRead = {
  groups: SiteGroup[];
  capped: boolean;
  /** Pages the site lists that this read didn't get to. */
  unread: number;
  source: "wordpress" | "sitemap";
};

export type SiteReadOptions = {
  /** A day (YYYY-MM-DD) for a later read, or null for the first full one. */
  since: string | null;
  /** The most pages to read in this request. */
  budget: number;
  /** Pages already stored, so a read can carry on where the last one stopped. */
  knownIds?: Set<number>;
  /** Stop starting new pages after this many milliseconds. */
  timeLimitMs?: number;
};

const FETCH_TIMEOUT_MS = 15_000;
const MAX_SITEMAPS = 40;
const MAX_REDIRECTS = 3;
const WORKERS = 3;
const PAUSE_BETWEEN_PAGES_MS = 300;
const GIVE_UP_AFTER_REFUSALS = 10;
const MAX_RETRY_WAIT_MS = 10_000;
const AGENT = "Mozilla/5.0 (compatible; OpenSEO-SiteCheck/1.0)";
const ASSET =
  /\.(jpe?g|png|gif|webp|svg|avif|pdf|zip|css|js|xml|ico|mp4|mp3)$/i;
// Cart, account and search pages aren't content, and stores refuse them to bots.
const NOT_CONTENT =
  /^\/(cart|checkout|account|search|password|apps|cdn-cgi)(\/|$)/i;

type Entry = { url: string; lastmod: string | null; type: string };

const bareHost = (host: string) => host.replace(/^www\./, "");

function typeOfPath(pathname: string): string {
  if (pathname.startsWith("/products/")) return "product";
  if (/^\/(blogs?|news)\//.test(pathname)) return "posts";
  return "pages";
}

/** One request that only ever follows redirects within the same site. */
async function getSameSite(url: string, accept: string) {
  const host = bareHost(new URL(url).hostname);
  let current = url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const response = await publicFetch(current, {
      headers: { "user-agent": AGENT, accept },
      redirect: "manual",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (response.status < 300 || response.status >= 400) return response;
    void response.body?.cancel().catch(() => {});
    const next = URL.parse(response.headers.get("location") ?? "", current);
    if (!next || !isCrawlableUrl(next.href)) return null;
    if (bareHost(next.hostname) !== host) return null;
    current = next.href;
  }
  return null;
}

async function textOf(url: string, accept: string): Promise<string | null> {
  try {
    const response = await getSameSite(url, accept);
    if (!response?.ok) {
      void response?.body?.cancel().catch(() => {});
      return null;
    }
    return await readBoundedText(response);
  } catch {
    return null;
  }
}

function locOf(block: string): string | null {
  const raw = /<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]\s]+)/i.exec(block)?.[1];
  return raw ? raw.replaceAll("&amp;", "&") : null;
}

async function collectEntries(origin: string): Promise<Entry[]> {
  const host = bareHost(new URL(origin).hostname);
  const queue = [`${origin}/sitemap.xml`];
  const seenMaps = new Set<string>();
  const found = new Map<string, Entry>();
  while (queue.length > 0 && seenMaps.size < MAX_SITEMAPS) {
    const mapUrl = queue.shift() ?? "";
    if (seenMaps.has(mapUrl) || !isCrawlableUrl(mapUrl)) continue;
    seenMaps.add(mapUrl);
    const xml = await textOf(mapUrl, "application/xml,text/xml");
    if (xml === null) continue;
    for (const [, block = ""] of xml.matchAll(
      /<sitemap\b[^>]*>([\s\S]*?)<\/sitemap>/gi,
    )) {
      const child = locOf(block);
      // Image and "agentic" maps list files for machines, not pages.
      if (child && !/agentic|image|video/i.test(child)) queue.push(child);
    }
    for (const [, block = ""] of xml.matchAll(
      /<url\b[^>]*>([\s\S]*?)<\/url>/gi,
    )) {
      const loc = locOf(block);
      const parsed = loc ? URL.parse(loc) : null;
      if (!parsed || !isCrawlableUrl(parsed.href)) continue;
      if (bareHost(parsed.hostname) !== host) continue;
      if (ASSET.test(parsed.pathname) || NOT_CONTENT.test(parsed.pathname)) {
        continue;
      }
      parsed.hash = "";
      const lastmod = /<lastmod>\s*([^<\s]+)/i.exec(block)?.[1] ?? null;
      found.set(parsed.href, {
        url: parsed.href,
        lastmod,
        type: typeOfPath(parsed.pathname),
      });
    }
  }
  // Pages and posts first: a big store's products shouldn't crowd them out.
  const order = ["pages", "posts", "product"];
  return sortBy([...found.values()], (entry) => order.indexOf(entry.type));
}

async function fetchPage(entry: Entry) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await getSameSite(entry.url, "text/html");
      if (!response) return { state: "skipped" as const };
      if (response.status === 429 || response.status === 403) {
        void response.body?.cancel().catch(() => {});
        const wait = Number(response.headers.get("retry-after")) * 1000;
        await sleep(Math.min(wait || 3000, MAX_RETRY_WAIT_MS));
        continue;
      }
      if (!response.ok) {
        void response.body?.cancel().catch(() => {});
        return { state: "skipped" as const };
      }
      const html = await readBoundedText(response);
      if (html === null) return { state: "skipped" as const };
      return {
        state: "ok" as const,
        item: pageFromHtml({ html, url: entry.url, lastmod: entry.lastmod }),
      };
    } catch {
      return { state: "skipped" as const };
    }
  }
  return { state: "refused" as const };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function readSitemapSite(
  origin: string,
  options: SiteReadOptions,
): Promise<SiteRead> {
  const { since, budget, knownIds } = options;
  const all = await collectEntries(origin);
  if (all.length === 0) {
    throw new AppError(
      "INTERNAL_ERROR",
      `${origin} has no WordPress API and no readable sitemap.xml, so there are no pages to read.`,
    );
  }
  // A later read needs what the site says changed, plus any page not stored
  // yet (a big store is read in stretches). A page with no date can't be told
  // apart from an unchanged one, so once stored it isn't fetched again.
  const wanted = since
    ? all.filter(
        (entry) =>
          (entry.lastmod !== null && entry.lastmod.slice(0, 10) >= since) ||
          !knownIds?.has(idFromPath(new URL(entry.url).pathname || "/")),
      )
    : all;
  const entries = wanted.slice(0, budget);
  const deadline =
    Date.now() + (options.timeLimitMs ?? Number.MAX_SAFE_INTEGER);
  const groups = new Map<string, WpItem[]>();
  let next = 0;
  let straightRefusals = 0;
  let read = 0;
  let skipped = 0;
  async function worker() {
    while (straightRefusals < GIVE_UP_AFTER_REFUSALS && Date.now() < deadline) {
      const entry = entries[next++];
      if (!entry) return;
      const result = await fetchPage(entry);
      straightRefusals = result.state === "refused" ? straightRefusals + 1 : 0;
      if (result.state === "skipped") skipped += 1;
      if (result.state === "ok") {
        read += 1;
        const list = groups.get(entry.type) ?? [];
        list.push(result.item);
        groups.set(entry.type, list);
      }
      await sleep(PAUSE_BETWEEN_PAGES_MS);
    }
  }
  await Promise.all(Array.from({ length: WORKERS }, worker));
  if (read === 0 && entries.length > 0 && skipped < entries.length) {
    throw new AppError(
      "INTERNAL_ERROR",
      `${origin} refused every page we asked for. Stores such as Shopify slow down automated readers; try again in a few minutes.`,
    );
  }
  // Pages that 404 stay in the sitemap for a while; they aren't "to read".
  const unread = Math.max(0, wanted.length - read - skipped);
  return {
    groups: [...groups].map(([type, items]) => ({ type, items })),
    capped: unread > 0,
    unread,
    source: "sitemap",
  };
}

/** True when the site answers WordPress's public API with a list. */
async function hasWordpressApi(origin: string): Promise<boolean> {
  try {
    const response = await fetch(
      `${origin}/wp-json/wp/v2/posts?per_page=1&_fields=id`,
      {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      },
    );
    if (!response.ok) return false;
    return Array.isArray(await response.json());
  } catch {
    return false;
  }
}

async function readWordpressSite(
  origin: string,
  since: string | null,
  budget: number,
): Promise<SiteRead> {
  const groups: SiteGroup[] = [];
  let capped = false;
  let left = budget;
  for (const type of TYPES) {
    if (left <= 0) {
      capped = true;
      break;
    }
    const fetched = await fetchType(origin, type, since, left);
    capped ||= fetched.capped;
    left -= fetched.items.length;
    groups.push({ type, items: fetched.items });
  }
  return { groups, capped, unread: 0, source: "wordpress" };
}

export async function readSite(
  origin: string,
  options: SiteReadOptions,
): Promise<SiteRead> {
  if (await hasWordpressApi(origin)) {
    return readWordpressSite(origin, options.since, options.budget);
  }
  const safeOrigin = new URL(await normalizeAndValidateStartUrl(origin)).origin;
  return readSitemapSite(safeOrigin, options);
}
