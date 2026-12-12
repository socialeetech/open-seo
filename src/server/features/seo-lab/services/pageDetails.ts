import { z } from "zod";
import { htmlToText } from "@/server/features/seo-lab/services/wordpressDiff";

// What the Pages view shows beyond title and description: the tags a search
// engine reads (canonical, robots, social tags, schema types) and the shape of
// the body (outline, images, links). Read from WordPress's public REST output,
// so it needs no crawler and no password.

const MAX_HEADINGS = 30;
const MAX_HEADING_CHARS = 140;

const pageDetailsSchema = z.object({
  canonical: z.string().nullable(),
  robots: z.string().nullable(),
  ogTitle: z.string().nullable(),
  ogDescription: z.string().nullable(),
  ogImage: z.string().nullable(),
  schemaTypes: z.array(z.string()),
  publishedAt: z.string().nullable(),
  headings: z.array(z.object({ level: z.number(), text: z.string() })),
  imageCount: z.number(),
  imagesMissingAlt: z.number(),
  internalLinks: z.number(),
  externalLinks: z.number(),
});
export type PageDetails = z.infer<typeof pageDetailsSchema>;

const yoastSchema = z
  .object({
    canonical: z.string().optional(),
    robots: z.record(z.string(), z.string()).optional(),
    og_title: z.string().optional(),
    og_description: z.string().optional(),
    og_image: z.array(z.object({ url: z.string().optional() })).optional(),
    schema: z
      .object({
        "@graph": z
          .array(
            z.object({
              "@type": z.union([z.string(), z.array(z.string())]).optional(),
            }),
          )
          .optional(),
      })
      .optional(),
  })
  .optional();

type YoastHead = z.infer<typeof yoastSchema>;
export const yoastHeadSchema = yoastSchema;

function robotsText(robots: Record<string, string> | undefined): string | null {
  if (!robots) return null;
  const parts = [robots.index, robots.follow].filter(
    (part): part is string => typeof part === "string" && part !== "",
  );
  return parts.length > 0 ? parts.join(", ") : null;
}

function schemaTypesOf(yoast: YoastHead): string[] {
  const types = new Set<string>();
  for (const node of yoast?.schema?.["@graph"] ?? []) {
    const type = node["@type"];
    for (const name of Array.isArray(type) ? type : type ? [type] : []) {
      types.add(name);
    }
  }
  return [...types];
}

function readHeadings(html: string) {
  const headings: PageDetails["headings"] = [];
  for (const match of html.matchAll(/<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1>/gi)) {
    const text = htmlToText(match[2] ?? "").slice(0, MAX_HEADING_CHARS);
    if (text !== "") headings.push({ level: Number(match[1]), text });
    if (headings.length >= MAX_HEADINGS) break;
  }
  return headings;
}

function countImages(html: string) {
  let imageCount = 0;
  let imagesMissingAlt = 0;
  for (const match of html.matchAll(/<img\b[^>]*>/gi)) {
    imageCount += 1;
    const alt = /\balt\s*=\s*"([^"]*)"/i.exec(match[0]);
    if (!alt || (alt[1] ?? "").trim() === "") imagesMissingAlt += 1;
  }
  return { imageCount, imagesMissingAlt };
}

function countLinks(html: string, pageUrl: string) {
  let host = "";
  try {
    host = new URL(pageUrl).hostname.replace(/^www\./, "");
  } catch {
    // No usable page address: every absolute link counts as external.
  }
  let internalLinks = 0;
  let externalLinks = 0;
  for (const match of html.matchAll(/<a\b[^>]*\bhref\s*=\s*"([^"]*)"/gi)) {
    const href = (match[1] ?? "").trim();
    if (href === "" || /^(#|mailto:|tel:|javascript:)/i.test(href)) continue;
    if (!/^https?:\/\//i.test(href)) {
      internalLinks += 1;
      continue;
    }
    try {
      const linked = new URL(href).hostname.replace(/^www\./, "");
      if (linked === host) internalLinks += 1;
      else externalLinks += 1;
    } catch {
      // A malformed link isn't evidence of either kind.
    }
  }
  return { internalLinks, externalLinks };
}

export function extractPageDetails(input: {
  html: string;
  pageUrl: string;
  publishedAt: string | null;
  yoast: YoastHead;
}): PageDetails {
  const { yoast } = input;
  return {
    canonical: yoast?.canonical ?? null,
    robots: robotsText(yoast?.robots),
    ogTitle: yoast?.og_title ?? null,
    ogDescription: yoast?.og_description ?? null,
    ogImage: yoast?.og_image?.[0]?.url ?? null,
    schemaTypes: schemaTypesOf(yoast),
    publishedAt: input.publishedAt,
    headings: readHeadings(input.html),
    ...countImages(input.html),
    ...countLinks(input.html, input.pageUrl),
  };
}

/** Stored details, or null for a row read before details existed or one that
 *  no longer parses: the page then shows what it has instead of failing. */
export function parseStoredDetails(raw: string | null): PageDetails | null {
  if (raw === null) return null;
  try {
    const parsed = pageDetailsSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
