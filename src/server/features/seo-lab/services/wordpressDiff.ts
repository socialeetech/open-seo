// What a WordPress sync can say about an edit. WordPress tells us a page was
// modified; comparing it with the last version we saw says what part of the
// page moved, which is what impact analysis needs ("title changed on 12 Dec"
// can be tested against search data, "page edited" can't).

export type PageSnapshot = {
  title: string;
  wordCount: number;
  contentHash: string;
  metaTitle: string | null;
  metaDescription: string | null;
};

const WORD_SHIFT_NOTED = 10;

export function describePageChange(
  previous: PageSnapshot | null,
  next: PageSnapshot,
  isNew = true,
): string {
  if (previous === null) {
    return isNew
      ? `New page: ${next.title}`
      : `Edited (first time seen): ${next.title}`;
  }
  const parts: string[] = [];
  if (previous.title !== next.title) parts.push("title changed");
  if (previous.metaTitle !== next.metaTitle) parts.push("SEO title changed");
  if (previous.metaDescription !== next.metaDescription) {
    parts.push("meta description changed");
  }
  if (previous.contentHash !== next.contentHash) {
    const shift = next.wordCount - previous.wordCount;
    parts.push(
      Math.abs(shift) >= WORD_SHIFT_NOTED
        ? `body ${shift > 0 ? "+" : "-"}${Math.abs(shift)} words`
        : "body text edited",
    );
  }
  if (parts.length === 0) {
    // Price, stock, images, plugin fields: edited, but not in anything we read.
    return `Edited (no change to title, text or SEO meta): ${next.title}`;
  }
  return `${parts.join(", ")}: ${next.title}`;
}

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#039;": "'",
  "&#8217;": "'",
  "&#8211;": "-",
  "&nbsp;": " ",
};

export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(
      /&(?:amp|lt|gt|quot|nbsp|#039|#8217|#8211);/g,
      (m) => ENTITIES[m] ?? m,
    )
    .replace(/\s+/g, " ")
    .trim();
}

export function countWords(text: string): number {
  return text === "" ? 0 : text.split(" ").length;
}

export async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Day the edit happened, from WordPress's own site-local stamp. */
export function changeDayFromModified(modified: string): string {
  return modified.slice(0, 10);
}

/** https origin of a site address, or null when it isn't a public https site. */
export function normalizeSiteUrl(input: string): string | null {
  let url: URL;
  try {
    url = new URL(
      input.trim().includes("://") ? input.trim() : `https://${input.trim()}`,
    );
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const host = url.hostname;
  // A real hostname: has a dot, isn't an IP literal, isn't a local name.
  if (!host.includes(".") || /^[\d.]+$/.test(host) || host.includes(":"))
    return null;
  if (host.endsWith(".local") || host.endsWith(".internal")) return null;
  return url.origin;
}

/** True when a page's first save and its latest edit are the same moment. */
export function isFreshlyPublished(date: string, modified: string): boolean {
  const gap = Math.abs(Date.parse(modified) - Date.parse(date));
  return Number.isFinite(gap) && gap < 10 * 60 * 1000;
}
