import { missingWords, wordsOf } from "@/shared/text-match";
import { SIGNAL_LABEL, type PageRead, type Signal } from "./types";

// Does the page answer what brought the visitor? Checked against the words of
// the search or ad, and against what kind of page that search calls for.

const LEAVES: Array<[RegExp, string]> = [
  [/\b(jobs?|salary|vacancy|careers?|internship)\b/i, "a job"],
  [
    /\b(free download|torrent|pdf|template|wallpaper|images?|png)\b/i,
    "a free file or picture",
  ],
  [/\b(customer care|complaint|login|track(ing)? order)\b/i, "support"],
];
const PRICE =
  /\b(price|prices|cost|costs|rate|fees?|charges|cheap|under \d+)\b/i;
const BUY = /\b(buy|shop|order|online|near me|for sale|price)\b/i;
const LEARN = /\b(what is|what are|how to|why|meaning|ideas|examples|vs)\b/i;

/** What the searcher wanted when it's something the site doesn't sell. */
export function wrongAudience(query: string): string | null {
  return LEAVES.find(([pattern]) => pattern.test(query))?.[1] ?? null;
}

export type QueryMatch = {
  query: string;
  fit: "good" | "weak" | "poor";
  reason: string | null;
};

/** `text` is everything the page says. */
export function matchQuery(
  query: string,
  page: PageRead,
  text: string,
): QueryMatch {
  const wanted = wrongAudience(query);
  if (wanted && missingWords(query, text).length > 0)
    return {
      query,
      fit: "poor",
      reason: `They were looking for ${wanted}, which this page doesn't offer.`,
    };
  if (LEARN.test(query) && page.kind === "product")
    return {
      query,
      fit: "poor",
      reason:
        "They want to learn, and the page asks them to buy. A guide that leads here would fit better.",
    };
  if (BUY.test(query) && page.kind === "article")
    return {
      query,
      fit: "poor",
      reason:
        "They are ready to buy, and the page is an article. Send them to the product or service.",
    };
  const shown = page.price !== null || page.pricesSeen.length > 0;
  if (PRICE.test(query) && !shown)
    return {
      query,
      fit: "poor",
      reason: "They asked about the price, and the page doesn't show one.",
    };
  const words = wordsOf(query).length;
  const gone = missingWords(query, text);
  if (words > 0 && gone.length / words >= 0.5)
    return {
      query,
      fit: "poor",
      reason: `The page never says "${gone.join(" ")}".`,
    };
  const late = missingWords(
    query,
    `${page.title} ${page.heading} ${page.opening}`,
  );
  if (words > 0 && late.length / words >= 0.5)
    return {
      query,
      fit: "weak",
      reason: `"${late.join(" ")}" only shows further down. Say it in the headline.`,
    };
  return { query, fit: "good", reason: null };
}

const PROMISES: Array<[RegExp, Signal]> = [
  [/free (shipping|delivery)/i, "free_delivery"],
  [/\b(cod|cash on delivery)\b/i, "cash_on_delivery"],
  [/\b(emi|instal?lments?)\b/i, "instalments"],
  [/\b(free (trial|demo|consultation|quote)|book a demo)\b/i, "trial"],
  [/\b(money.?back|refund|easy returns?)\b/i, "returns"],
  [/\b(warranty|guarantee)\b/i, "warranty"],
];

const squeeze = (value: string) => value.toLowerCase().replace(/[\s,]/g, "");

/** What the ad promises that the page doesn't repeat. */
export function brokenPromises(
  ad: string,
  page: PageRead,
  text: string,
): string[] {
  const broken = PROMISES.filter(
    ([pattern, signal]) => pattern.test(ad) && !page.signals.includes(signal),
  ).map(([, signal]) => SIGNAL_LABEL[signal]);
  // Exact offers: "50% off", "₹499". A different number on the page is worse
  // than none.
  const said = squeeze(text);
  const offers = ad.match(/\d+\s?%|(?:₹|rs\.?|\$|€|£)\s?[\d,]+/gi) ?? [];
  for (const offer of new Set(offers))
    if (!said.includes(squeeze(offer))) broken.push(offer.trim());
  return broken;
}
