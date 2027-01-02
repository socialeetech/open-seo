import { int, pct, rate, sumBy } from "./stats";
import {
  SIGNAL_LABEL,
  type Cause,
  type PageRead,
  type Signal,
  type SiteFacts,
  type SiteType,
} from "./types";

// What the visitors' numbers can't say on their own: who was left out, ads
// that hide among free traffic, and doubts the busiest pages all leave open.

const wide = (
  cause: Omit<Cause, "url" | "lost" | "confidence"> & Partial<Cause>,
): Cause => ({ url: null, lost: null, confidence: "strong", ...cause });

/** Below this, a few odd visits aren't worth a word. */
const WORTH_SAYING = 0.1;
const MANY_CHECKOUTS = 20;

export function recordingCauses(facts: SiteFacts): Cause[] {
  const { audience } = facts;
  const causes: Cause[] = [];
  const removed = audience.recorded - audience.kept;
  if (
    audience.choice === "people" &&
    audience.recorded > 0 &&
    removed / audience.recorded >= WORTH_SAYING
  )
    causes.push(
      wide({
        id: "measure:bots",
        stage: "measure",
        title: `${pct(removed / audience.recorded)} of the visits Analytics recorded don't look like people`,
        detail: `${int(audience.recorded)} were recorded and ${int(audience.kept)} are left. The rest come from countries where almost nobody stays or buys, or from your own team. They are left out of everything below.`,
        evidence: audience.countries
          .filter((c) => !c.kept)
          .slice(0, 5)
          .map(
            (c) =>
              `${c.name}: ${int(c.sessions)} visits, ${pct(rate(c.engaged, c.sessions))} stayed`,
          ),
        fixes: [
          "Don't read conversion rates in Analytics or Shopify without the same filter: open a country filter first.",
          "Turn on bot protection in front of the site, or ask your host to challenge these countries.",
          "If you do sell in one of them, pick it under Visitors at the top.",
        ],
      }),
    );
  if (facts.removedCheckouts >= MANY_CHECKOUTS)
    causes.push(
      wide({
        id: "measure:checkouts",
        stage: "measure",
        title: `Visits that don't look like people opened your checkout ${int(facts.removedCheckouts)} times`,
        detail:
          "These visits are left out here, but checkouts nobody meant to finish can be scripts that test stolen cards.",
        evidence: [],
        fixes: [
          "Look through abandoned checkouts and failed payments for odd names, emails or many tries in a row.",
          "Ask your payment provider about card-testing protection, and turn on a captcha at checkout.",
        ],
        confidence: "check",
      }),
    );
  const hidden = sumBy(facts.mislabelledAds, (a) => a.sessions);
  if (hidden >= 10)
    causes.push(
      wide({
        id: "measure:ads",
        stage: "measure",
        title:
          "Your ads are tagged so that Analytics counts them as free traffic",
        detail: `${int(hidden)} ad visits carry a utm_medium Analytics doesn't know as paid, so they sit under organic social and the ads look like they bring nothing. They are counted as ads here.`,
        evidence: facts.mislabelledAds
          .slice(0, 6)
          .map((a) => `${a.name}: ${int(a.sessions)} visits`),
        fixes: [
          "Use utm_medium=paid_social for Meta and utm_medium=cpc for search ads, in every campaign.",
          "Keep one spelling per source. Put the placement in utm_content instead.",
        ],
      }),
    );
  return causes;
}

/** What a buyer looks for on this kind of page before going on. */
export function expectedSignals(siteType: SiteType, read: PageRead): Signal[] {
  if (read.kind === "article") return [];
  if (siteType === "leads") return ["proof", "testimonials", "phone", "faq"];
  if (read.kind === "collection") return ["reviews", "free_delivery"];
  if (read.kind === "home") return ["reviews", "free_delivery", "returns"];
  return [
    "reviews",
    "returns",
    "delivery_time",
    "secure_payment",
    // Many Indian buyers won't pay a new shop up front.
    ...(read.currency === "INR" ? (["cash_on_delivery"] as const) : []),
  ];
}

export const missingSignals = (siteType: SiteType, read: PageRead) =>
  expectedSignals(siteType, read).filter(
    (s) =>
      !read.signals.includes(s) &&
      !(s === "reviews" && read.signals.includes("testimonials")),
  );

/** Fewer than this doesn't convince anyone. */
const FEW_REVIEWS = 5;

/** The same doubts left open on page after page are the site's, not a page's. */
export function offerCauses(
  siteType: SiteType,
  reads: Array<{ page: string; read: PageRead }>,
): Cause[] {
  const causes: Cause[] = [];
  const counts = new Map<Signal, string[]>();
  for (const { page, read } of reads)
    for (const signal of missingSignals(siteType, read))
      counts.set(signal, [...(counts.get(signal) ?? []), page]);
  const common = [...counts].filter(
    ([, pages]) => pages.length >= Math.max(2, reads.length / 2),
  );
  if (common.length > 0)
    causes.push(
      wide({
        id: "offer:site",
        stage: "decide",
        title: `Your busiest pages don't show ${common.map(([s]) => SIGNAL_LABEL[s]).join(", ")}`,
        detail:
          "We read the pages most visitors land on. These are the answers people look for before they pay a shop they don't know.",
        evidence: common.map(
          ([signal, pages]) =>
            `${SIGNAL_LABEL[signal]}: not on ${pages.join(", ")}`,
        ),
        fixes: [
          "Put the ones that are true for you in one line under the price or main button, not in the footer.",
          "Add them to the theme's template, so every page gets them at once.",
        ],
        confidence: "likely",
      }),
    );
  const unclear = reads.filter((r) => r.read.deliveryUnclear);
  if (unclear.length > 0)
    causes.push(
      wide({
        id: "offer:delivery",
        stage: "decide",
        title:
          'Pages promise free delivery and also say it is "calculated at checkout"',
        detail:
          "The second line usually sits right under the price, so people expect an extra cost and never reach the promise further down.",
        evidence: unclear.map((r) => r.page),
        fixes: [
          'Replace the line under the price with "Free delivery, all taxes included".',
        ],
        url: unclear[0]?.page ?? null,
      }),
    );
  const thin = reads.filter(
    (r) => r.read.reviews !== null && r.read.reviews < FEW_REVIEWS,
  );
  if (thin.length > 0)
    causes.push(
      wide({
        id: "offer:reviews",
        stage: "decide",
        title: "Busy products have hardly any reviews",
        detail:
          "One or two reviews read like friends and family. Buyers trust a number more than five stars.",
        evidence: thin.map((r) => `${r.page}: ${int(r.read.reviews ?? 0)}`),
        fixes: [
          "Ask every buyer a week after delivery, with a small thank-you for a photo.",
          "Until a product has its own, show the shop's total near the price.",
        ],
        confidence: "likely",
      }),
    );
  const choosy = reads.filter((r) => r.read.choices >= 2);
  if (choosy.length > 0)
    causes.push(
      wide({
        id: "offer:choices",
        stage: "act",
        title:
          "People must make several choices before they can add to the cart",
        detail: `${choosy.map((r) => `${r.page} asks for ${r.read.choices}`).join(", ")}. Until then the main button doesn't do what they came for.`,
        evidence: [],
        fixes: [
          "Preselect the most bought option, and leave only what you can't guess, such as size.",
          'Make the button name what is missing: "Choose your size".',
        ],
        confidence: "check",
      }),
    );
  return causes;
}
