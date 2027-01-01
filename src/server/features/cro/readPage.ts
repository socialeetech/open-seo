import { pageFromHtml } from "@/server/features/seo-lab/services/siteHtml";
import {
  countWords,
  htmlToText,
} from "@/server/features/seo-lab/services/wordpressDiff";
import { isCrawlableUrl } from "@/server/lib/audit/url-policy";
import { publicFetch } from "@/server/lib/public-fetch";
import { readBoundedText } from "@/server/lib/scrape";
import { SIGNALS, type PageRead, type Signal } from "@/shared/cro/types";

// One public page, read the way a buyer reads it: what is offered, for how
// much, what backs it up and what they are asked to do. Free: it is a plain
// request for the page. A page built entirely in the browser shows little
// here, and the caller says so.

const FETCH_TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 3;
const AGENT =
  "Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (compatible; OpenSEO-SiteCheck/1.0)";
const OPENING_CHARS = 700;
const MAX_TEXT = 60_000;

export type ReadResult =
  | { ok: true; read: PageRead; text: string }
  | { ok: false; reason: string };

const SIGNAL_PATTERNS: Record<Exclude<Signal, "reviews">, RegExp> = {
  free_delivery: /free (shipping|delivery)|(shipping|delivery) (is )?free/i,
  delivery_time:
    /(deliver(ed|y)?|ships?|dispatch(ed)?|arrives?)\b.{0,40}\b(\d+\s?(-|to|–)\s?\d+|\d+)\s?(working |business )?(hours?|hrs?|days?)|same.day delivery|next.day delivery/i,
  returns:
    /\breturns?\b.{0,20}\b(policy|days?|easy|free|within)|\b(easy|free|\d+.days?) returns?\b|money.?back|\brefunds?\b/i,
  cash_on_delivery: /cash on delivery|\bCOD\b|pay on delivery/i,
  instalments: /\bEMI\b|instal?lments?|pay later/i,
  warranty: /warranty|guarantee/i,
  discount:
    /\d+\s?% off|\bsale\b|\bcoupon\b|promo code|\bsave (₹|rs|\$|€|£|\d)/i,
  testimonials:
    /testimonials?|what (our )?(customers|clients|parents|students|users|people) say|success stor(y|ies)|case stud(y|ies)/i,
  proof:
    /\b\d+\+? (years|clients|customers|brands|projects|students|centres|centers|happy)|award|certified|\bISO\b|trusted by|as seen (in|on)/i,
  faq: /\bFAQs?\b|frequently asked|common questions/i,
  video: /<(video|iframe[^>]+(youtube|vimeo|wistia))/i,
  chat: /wa\.me|api\.whatsapp|whatsapp|live chat|intercom|tawk\.to|crisp\.chat/i,
  phone: /href=["']tel:/i,
  trial:
    /free (trial|demo|consultation|quote|audit|sample)|book a (free )?(demo|call|visit|consultation)|request a (demo|quote|callback)/i,
  secure_payment:
    /secure (payment|checkout)|\bUPI\b|razorpay|paypal|visa|mastercard|payment (methods|options)/i,
};
/** These show in the markup, not in the words. */
const IN_MARKUP = new Set<Signal>(["video", "chat", "phone"]);

type Json = Record<string, unknown>;
const isRecord = (v: unknown): v is Json =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function structured(html: string): Json[] {
  const found: Json[] = [];
  const walk = (value: unknown, depth: number) => {
    if (depth > 5) return;
    if (Array.isArray(value)) for (const v of value) walk(v, depth + 1);
    else if (isRecord(value)) {
      found.push(value);
      for (const v of Object.values(value))
        if (typeof v === "object") walk(v, depth + 1);
    }
  };
  for (const [, body = ""] of html.matchAll(
    /<script\b[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    try {
      walk(JSON.parse(body), 0);
    } catch {
      // Broken structured data is common. The page's text still counts.
    }
  }
  return found;
}

const hasType = (node: Json, pattern: RegExp) =>
  [node["@type"]].flat().some((t) => typeof t === "string" && pattern.test(t));

function amount(value: unknown): number | null {
  const n =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value.replace(/[^\d.]/g, "") || NaN)
        : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}

const meta = (html: string, name: string) =>
  new RegExp(
    `<meta\\b[^>]*(?:property|name)=["']${name}["'][^>]*content=["']([^"']+)`,
    "i",
  ).exec(html)?.[1] ?? null;

function offerOf(nodes: Json[], html: string) {
  const offer = nodes.find(
    (n) =>
      hasType(n, /^(Aggregate)?Offer$/) &&
      amount(n["price"] ?? n["lowPrice"]) !== null,
  );
  const ratings = nodes.find((n) => hasType(n, /^AggregateRating$/));
  const currency = offer?.["priceCurrency"];
  const availability = nodes
    .filter((n) => hasType(n, /^Offer$/))
    .flatMap((n) =>
      typeof n["availability"] === "string" ? [n["availability"]] : [],
    );
  return {
    price: offer
      ? amount(offer["price"] ?? offer["lowPrice"])
      : amount(
          meta(html, "product:price:amount") ?? meta(html, "og:price:amount"),
        ),
    currency:
      typeof currency === "string"
        ? currency
        : (meta(html, "product:price:currency") ??
          meta(html, "og:price:currency")),
    // Sold out only when every size or colour is.
    inStock:
      availability.length === 0
        ? null
        : availability.some((a) => !/OutOfStock|SoldOut/i.test(a)),
    rating: amount(ratings?.["ratingValue"]),
    reviews: amount(ratings?.["reviewCount"] ?? ratings?.["ratingCount"]),
  };
}

/** What a person fills in, in the longest form that isn't search or login. */
function formFields(content: string): number | null {
  const counts = [...content.matchAll(/<form\b[\s\S]*?<\/form>/gi)].flatMap(
    ([form]) => {
      if (/type=["']?(password|search)|role=["']search/i.test(form)) return [];
      const inputs = [
        ...form.matchAll(/<(input|select|textarea)\b[^>]*>/gi),
      ].filter(
        ([tag]) =>
          !/type=["']?(hidden|submit|button|radio|image|reset)/i.test(tag),
      ).length;
      return inputs > 0 ? [inputs] : [];
    },
  );
  return counts.length > 0 ? Math.max(...counts) : null;
}

const ACTION =
  /\b(buy|add to (cart|bag)|order|book|get|enquir|inquir|call|contact|start|sign up|apply|request|download|shop|subscribe|whatsapp|quote|visit|enrol)/i;

function buttonsOf(content: string): string[] {
  const labels = [
    ...content.matchAll(
      /<(button|a)\b[^>]*>([\s\S]{1,300}?)<\/\1>|<input\b[^>]*type=["']?submit[^>]*value=["']([^"']+)/gi,
    ),
  ].map(([, , inner, value]) => (value ?? htmlToText(inner ?? "")).trim());
  return [
    ...new Set(labels.filter((l) => l.length < 40 && ACTION.test(l))),
  ].slice(0, 6);
}

export function readHtml(html: string, url: string) {
  const item = pageFromHtml({ html, url, lastmod: null });
  const content = item.content?.rendered ?? "";
  const text = htmlToText(content).slice(0, MAX_TEXT);
  const nodes = structured(html);
  const offer = offerOf(nodes, html);
  const was =
    /<(?:s|del|strike)\b[^>]*>([\s\S]{1,120}?)<\/(?:s|del|strike)>/i.exec(
      content,
    )?.[1];
  const wasPrice = was ? amount(htmlToText(was)) : null;
  const signals: Signal[] = SIGNALS.filter(
    (signal) =>
      signal !== "reviews" &&
      SIGNAL_PATTERNS[signal].test(IN_MARKUP.has(signal) ? html : text),
  );
  const reviewed =
    offer.rating !== null ||
    offer.reviews !== null ||
    /\b\d[\d,]* (reviews|ratings)\b/i.test(text);
  const read: PageRead = {
    url,
    title: item.yoast_head_json?.title ?? "",
    heading: item.title?.rendered ?? "",
    kind: nodes.some((n) => hasType(n, /^Product(Group)?$/))
      ? "product"
      : nodes.some((n) => hasType(n, /(Article|BlogPosting)$/))
        ? "article"
        : "other",
    ...offer,
    wasPrice:
      wasPrice !== null && offer.price !== null && wasPrice > offer.price
        ? wasPrice
        : null,
    signals: reviewed ? [...signals, "reviews"] : signals,
    pricesSeen: [
      ...new Set(
        text.match(/(?:₹|\bRs\.?|\bINR|\$|€|£)\s?\d[\d,]*(?:\.\d+)?/gi) ?? [],
      ),
    ].slice(0, 5),
    formFields: formFields(content),
    buttons: buttonsOf(content),
    sections: [...content.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi)]
      .map(([, inner = ""]) => htmlToText(inner).slice(0, 80))
      .filter(Boolean)
      .slice(0, 25),
    opening: text.slice(0, OPENING_CHARS),
    words: countWords(text),
  };
  return { read, text };
}

/** Reads one page. Redirects are followed here so each hop is checked. */
export async function readPage(url: string): Promise<ReadResult> {
  let current = url;
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!isCrawlableUrl(current))
        return { ok: false, reason: "That address isn't a public page." };
      const response = await publicFetch(current, {
        headers: { "user-agent": AGENT, accept: "text/html" },
        redirect: "manual",
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (response.ok) {
        const html = await readBoundedText(response);
        if (html === null)
          return { ok: false, reason: "The page is too big to read." };
        const page = readHtml(html, url);
        return page.read.words < 30
          ? {
              ok: false,
              reason:
                "The page is built in the browser, so its text can't be read from here.",
            }
          : { ok: true, ...page };
      }
      void response.body?.cancel().catch(() => {});
      const location = response.headers.get("location");
      if (response.status < 300 || response.status >= 400 || !location)
        return {
          ok: false,
          reason: [401, 403, 429, 503].includes(response.status)
            ? "The site doesn't let tools read it."
            : `The page answers with an error (${response.status}).`,
        };
      current = new URL(location, current).href;
    }
    return { ok: false, reason: "The page redirects too many times." };
  } catch {
    return { ok: false, reason: "The page couldn't be reached." };
  }
}
