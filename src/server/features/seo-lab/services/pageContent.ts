import { htmlToText } from "@/server/features/seo-lab/services/wordpressDiff";

// What a page's own content says about its structure: where it links, how it
// opens, whether it has questions, lists and tables. Read from the content
// WordPress hands out, so there is no crawler and no rendering.

const MAX_TEXT_CHARS = 4000;
const MAX_ANCHOR_CHARS = 80;
const ASSET =
  /\.(jpe?g|png|gif|webp|svg|avif|pdf|zip|css|js|xml|ico|mp4|mp3)$/i;
const NOT_A_PAGE = /^\/(wp-content|wp-json|wp-admin|wp-includes|feed)(\/|$)/i;
const QUESTION_START =
  /^(what|why|how|when|where|which|who|can|could|should|does|do|is|are|will|am)\b/i;

export type PageContent = {
  links: { to: string; anchor: string }[];
  /** The body's words, cut to what link matching needs. */
  text: string;
  words: number;
  questionHeadings: number;
  hasFaqHeading: boolean;
  lists: number;
  tables: number;
  firstParagraphWords: number;
};

function readLinks(html: string, pageUrl: string) {
  const host = new URL(pageUrl).hostname.replace(/^www\./, "");
  const links: PageContent["links"] = [];
  for (const match of html.matchAll(
    /<a\b[^>]*?\bhref\s*=\s*["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi,
  )) {
    const href = (match[1] ?? "").trim();
    if (href === "" || /^(#|mailto:|tel:|javascript:)/i.test(href)) continue;
    let url: URL;
    try {
      url = new URL(href, pageUrl);
    } catch {
      continue;
    }
    if (url.hostname.replace(/^www\./, "") !== host) continue;
    if (ASSET.test(url.pathname) || NOT_A_PAGE.test(url.pathname)) continue;
    url.hash = "";
    url.search = "";
    const inner = match[2] ?? "";
    const alt = /<img\b[^>]*\balt\s*=\s*["']([^"']*)["']/i.exec(inner)?.[1];
    const anchor = (htmlToText(inner) || alt || "").slice(0, MAX_ANCHOR_CHARS);
    links.push({ to: url.toString(), anchor });
  }
  return links;
}

export function readContent(html: string, pageUrl: string): PageContent {
  const text = htmlToText(html);
  const headings = [
    ...html.matchAll(/<h([2-4])\b[^>]*>([\s\S]*?)<\/h\1>/gi),
  ].map((m) => htmlToText(m[2] ?? ""));
  const firstParagraph = /<p\b[^>]*>([\s\S]*?)<\/p>/i.exec(html)?.[1] ?? "";
  const firstText = htmlToText(firstParagraph);
  return {
    links: readLinks(html, pageUrl),
    text: text.slice(0, MAX_TEXT_CHARS),
    words: text === "" ? 0 : text.split(" ").length,
    questionHeadings: headings.filter(
      (h) => h.endsWith("?") || QUESTION_START.test(h),
    ).length,
    hasFaqHeading: headings.some((h) =>
      /\b(faqs?|frequently asked)\b/i.test(h),
    ),
    lists: (html.match(/<(ul|ol)\b/gi) ?? []).length,
    tables: (html.match(/<table\b/gi) ?? []).length,
    firstParagraphWords: firstText === "" ? 0 : firstText.split(" ").length,
  };
}
