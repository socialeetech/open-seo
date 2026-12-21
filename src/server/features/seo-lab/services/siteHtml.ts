import type { WpItem } from "@/server/features/seo-lab/services/wordpressApi";
import { htmlToText } from "@/server/features/seo-lab/services/wordpressDiff";

// Turns one public web page into the same shape WordPress's REST API gives, so
// the rest of SEO Lab (edit log, Pages, page score, link map) reads a Shopify,
// Wix or hand-built site the same way it reads WordPress. Only what the page
// itself says is read: the head tags, the structured data and the body.

const ATTRIBUTE = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const NEVER_PUBLISHED = "1970-01-01T00:00:00Z";

function attributesOf(tag: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const match of tag.matchAll(ATTRIBUTE)) {
    found.set((match[1] ?? "").toLowerCase(), match[2] ?? match[3] ?? "");
  }
  return found;
}

function metaContent(html: string, key: "name" | "property", value: string) {
  for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attributes = attributesOf(match[0]);
    if (attributes.get(key)?.toLowerCase() === value) {
      const content = htmlToText(attributes.get("content") ?? "");
      return content === "" ? null : content;
    }
  }
  return null;
}

function canonicalOf(html: string): string | null {
  for (const match of html.matchAll(/<link\b[^>]*>/gi)) {
    const attributes = attributesOf(match[0]);
    if (attributes.get("rel")?.toLowerCase() === "canonical") {
      return attributes.get("href") ?? null;
    }
  }
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Every "@type" in a JSON-LD value, however deeply it is nested. */
function collectTypes(value: unknown, into: Set<string>, depth = 0) {
  if (depth > 6) return;
  if (Array.isArray(value)) {
    for (const item of value) collectTypes(item, into, depth + 1);
    return;
  }
  if (!isRecord(value)) return;
  const type = value["@type"];
  if (typeof type === "string") into.add(type);
  if (Array.isArray(type)) {
    for (const name of type) if (typeof name === "string") into.add(name);
  }
  for (const child of Object.values(value))
    collectTypes(child, into, depth + 1);
}

function readStructuredData(html: string) {
  const types = new Set<string>();
  let published: string | null = null;
  for (const match of html.matchAll(
    /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    let data: unknown;
    try {
      data = JSON.parse(match[1] ?? "");
    } catch {
      continue;
    }
    collectTypes(data, types);
    if (published === null && isRecord(data)) {
      const date = data["datePublished"];
      if (typeof date === "string") published = date;
    }
  }
  return { types: [...types], published };
}

function robotsOf(html: string): Record<string, string> | undefined {
  const content = metaContent(html, "name", "robots");
  if (content === null) return undefined;
  const tokens = content.toLowerCase().split(/[\s,]+/);
  return {
    index: tokens.includes("noindex") ? "noindex" : "index",
    follow: tokens.includes("nofollow") ? "nofollow" : "follow",
  };
}

/** The part of the page that is its own content, without the site's chrome. */
function bodyHtml(html: string): string {
  const main = /<main\b[^>]*>([\s\S]*?)<\/main>/i.exec(html)?.[1];
  const body =
    main ?? /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(html)?.[1] ?? html;
  const withoutNoise = body.replace(
    /<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi,
    " ",
  );
  return main
    ? withoutNoise
    : withoutNoise.replace(/<(header|footer|nav)\b[\s\S]*?<\/\1>/gi, " ");
}

/** A stable whole number for an address; the pages table keys on a number. */
export function idFromPath(url: string): number {
  let hash = 2166136261;
  for (const char of url) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 1) + 1;
}

export function pageFromHtml(input: {
  html: string;
  url: string;
  lastmod: string | null;
}): WpItem {
  const { html, url } = input;
  const content = bodyHtml(html);
  const structured = readStructuredData(html);
  const headTitle = htmlToText(
    /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "",
  );
  const h1 = htmlToText(
    /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(content)?.[1] ?? "",
  );
  const modified = input.lastmod ?? NEVER_PUBLISHED;
  const image = metaContent(html, "property", "og:image");
  return {
    id: idFromPath(new URL(url).pathname || "/"),
    link: url,
    date:
      metaContent(html, "property", "article:published_time") ??
      structured.published ??
      modified,
    modified,
    title: { rendered: h1 || headTitle || url },
    content: { rendered: content },
    yoast_head_json: {
      title: headTitle || undefined,
      description: metaContent(html, "name", "description") ?? undefined,
      canonical: canonicalOf(html) ?? undefined,
      robots: robotsOf(html),
      og_title: metaContent(html, "property", "og:title") ?? undefined,
      og_description:
        metaContent(html, "property", "og:description") ?? undefined,
      og_image: image ? [{ url: image }] : undefined,
      schema: { "@graph": structured.types.map((name) => ({ "@type": name })) },
    },
  };
}
