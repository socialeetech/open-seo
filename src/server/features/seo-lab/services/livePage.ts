import { yoastHeadSchema } from "@/server/features/seo-lab/services/pageDetails";
import { pageFromHtml } from "@/server/features/seo-lab/services/siteHtml";
import { isCrawlableUrl } from "@/server/lib/audit/url-policy";
import { describeError } from "@/server/lib/errors";
import { publicFetch } from "@/server/lib/public-fetch";
import { readBoundedText } from "@/server/lib/scrape";
import type { LivePage } from "@/shared/drop-watch/diagnose";

const FETCH_TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 3;
const AGENT = "Mozilla/5.0 (compatible; OpenSEO-SiteCheck/1.0)";
const bareHost = (url: string) => new URL(url).hostname.replace(/^www\./, "");

const IMAGES_CHECKED = 4;

async function imageIsMissing(url: string): Promise<boolean> {
  try {
    const response = await publicFetch(url, {
      method: "HEAD",
      headers: { "user-agent": AGENT },
      redirect: "manual",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    return response.status === 404 || response.status === 410;
  } catch {
    // Not reaching it isn't proof that it's gone.
    return false;
  }
}

/** One page as it is right now, for finding out why its traffic fell. */
export async function readLivePage(url: string): Promise<LivePage> {
  const host = bareHost(url);
  let current = url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!isCrawlableUrl(current))
      return { state: "unread", reason: "its address isn't a public page." };
    let response: Response;
    try {
      response = await publicFetch(current, {
        headers: { "user-agent": AGENT, accept: "text/html" },
        redirect: "manual",
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
    } catch (error) {
      console.warn("[drop-watch] page not read:", describeError(error));
      return {
        state: "unread",
        reason:
          error instanceof Error && error.name === "TimeoutError"
            ? "it didn't answer in time."
            : "we couldn't connect to it.",
      };
    }
    if (response.ok) {
      const html = await readBoundedText(response);
      if (html === null)
        return { state: "unread", reason: "it is too big to read." };
      const item = pageFromHtml({ html, url: current, lastmod: null });
      const head = yoastHeadSchema.parse(item.yoast_head_json);
      const inBody = [
        ...(item.content?.rendered ?? "").matchAll(
          /<img\b[^>]*?\ssrc\s*=\s*["']([^"']+)["']/gi,
        ),
      ].flatMap(([, src = ""]) => {
        const image = URL.parse(src.replaceAll("&amp;", "&"), current);
        return image && isCrawlableUrl(image.href) ? [image.href] : [];
      });
      const main = URL.parse(head?.og_image?.[0]?.url ?? "", current);
      const images = [
        ...new Set([
          ...(main && head?.og_image && isCrawlableUrl(main.href)
            ? [main.href]
            : []),
          ...inBody,
        ]),
      ];
      const checked = await Promise.all(
        images
          .slice(0, IMAGES_CHECKED)
          .map(async (image) => ((await imageIsMissing(image)) ? [image] : [])),
      );
      return {
        state: "read",
        finalUrl: current,
        title: item.yoast_head_json?.title ?? null,
        description: item.yoast_head_json?.description ?? null,
        noindex:
          head?.robots?.index === "noindex" ||
          /\bnoindex\b/i.test(response.headers.get("x-robots-tag") ?? ""),
        canonical: head?.canonical
          ? (URL.parse(head.canonical, current)?.href ?? null)
          : null,
        hasImage: images.length > 0 || /<img\b/i.test(html),
        brokenImages: checked.flat(),
        // Every variant has to be sold out, not just one size.
        soldOut:
          /schema\.org\/OutOfStock/i.test(html) &&
          !/schema\.org\/(InStock|LimitedAvailability|PreOrder|BackOrder)/i.test(
            html,
          ),
      };
    }
    void response.body?.cancel().catch(() => {});
    if (response.status < 300 || response.status >= 400) {
      // A refused robot says nothing about what Google or a person sees.
      return [404, 410].includes(response.status) || response.status >= 500
        ? { state: "error", status: response.status }
        : {
            state: "unread",
            reason: `it refused our check (${response.status}).`,
          };
    }
    const next = URL.parse(response.headers.get("location") ?? "", current);
    if (!next) return { state: "unread", reason: "its redirect is broken." };
    current = next.href;
    if (bareHost(next.href) !== host)
      return { state: "unread", reason: `it redirects to ${next.hostname}.` };
  }
  return { state: "unread", reason: "it redirects too many times." };
}
