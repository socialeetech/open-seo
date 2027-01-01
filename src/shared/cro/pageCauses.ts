import { brokenPromises, matchQuery, type QueryMatch } from "./match";
import type { OfferComparison } from "./offer";
import type { SectionReport } from "./sections";
import { behaviourCauses, speedCauses } from "./behaviourCauses";
import { rankCauses } from "./rank";
import { conversionsText, int, pct, sumBy } from "./stats";
import {
  SIGNAL_LABEL,
  type Behaviour,
  type Cause,
  type Counts,
  type PageRead,
  type Signal,
  type SiteType,
} from "./types";
import type { PageVerdict } from "./verdict";

// One page, asked every question: who comes and what they expected, what they
// see, where they stop, how the offer compares and what stops them finishing.

export type PageFacts = {
  siteType: SiteType;
  url: string;
  verdict: PageVerdict | null;
  /** The live page and all its words, or null when it couldn't be read. */
  live: { read: PageRead; text: string } | null;
  /** Ad and Google searches that lead here. */
  queries: Array<Counts & { name: string; from: "ad" | "google" }>;
  /** The ad's own words, when someone pasted them. */
  adText: string | null;
  sections: SectionReport | null;
  offer: OfferComparison | null;
  behaviour: Behaviour[];
  lcpMs: number | null;
  form: { starts: number; submits: number } | null;
};

/** What buyers look for before they commit. Missing on the page alone is only
 *  worth a check; missing while rivals show it is a reason. */
const EXPECTED: Record<SiteType, Signal[]> = {
  ecommerce: ["reviews", "returns", "delivery_time", "secure_payment"],
  leads: ["proof", "testimonials", "phone", "faq"],
};

const list = (signals: Signal[]) =>
  signals.map((s) => SIGNAL_LABEL[s]).join(", ");

export function matchQueries(
  facts: PageFacts,
): Array<QueryMatch & Counts & { from: "ad" | "google" }> {
  const { live } = facts;
  if (!live) return [];
  return facts.queries.map((q) => ({
    ...matchQuery(q.name, live.read, live.text),
    sessions: q.sessions,
    conversions: q.conversions,
    from: q.from,
  }));
}

type Draft = Omit<Cause, "url" | "lost"> & { lost?: number | null };
type Add = (cause: Draft) => void;

/** The verdict, when it found something wrong. */
const faultOf = ({ verdict }: PageFacts) =>
  verdict?.verdict === "page" || verdict?.verdict === "match" ? verdict : null;

function arrive(facts: PageFacts, add: Add) {
  const { live } = facts;
  const main = faultOf(facts);
  const matches = matchQueries(facts);
  const poor = matches.filter((m) => m.fit !== "good");
  const visits = sumBy(matches, (m) => m.sessions);
  const poorVisits = sumBy(poor, (m) => m.sessions);
  if (poor.length > 0 && poorVisits >= visits * 0.2)
    add({
      id: "match:queries",
      stage: "arrive",
      title: `${pct(poorVisits / visits)} of search visits want something this page doesn't say up front`,
      detail:
        "The page has to answer the search in its first screen, or people go back.",
      evidence: poor
        .slice(0, 6)
        .map((m) => `"${m.query}" (${int(m.sessions)} visits): ${m.reason}`),
      fixes: [
        "Work the biggest search's words into the headline and first lines.",
        "Give searches with a different need their own page.",
      ],
      lost: main?.verdict === "match" ? main.lost : null,
      confidence: main?.verdict === "match" ? "strong" : "likely",
    });
  else if (main?.verdict === "match" && main.source)
    add({
      id: "match:source",
      stage: "arrive",
      title: `${main.source.name} visitors expect something else`,
      detail: `They convert far less here while everyone else does fine: ${conversionsText(main.source.conversions)} from ${int(main.source.sessions)} visits.`,
      evidence: [],
      fixes: [
        "Paste that ad's text above to check its promises against the page.",
        "Repeat the ad's headline, price and offer at the top.",
      ],
      lost: main.lost,
      confidence: "strong",
    });

  if (facts.adText && live) {
    const broken = brokenPromises(facts.adText, live.read, live.text);
    if (broken.length > 0)
      add({
        id: "match:promise",
        stage: "arrive",
        title: "The ad promises things the page doesn't repeat",
        detail: `Missing on the page: ${broken.join(", ")}.`,
        evidence: [`Ad: "${facts.adText.slice(0, 200)}"`],
        fixes: ["Show the same offer at the top of the page, word for word."],
        confidence: "strong",
      });
  }
}

function look(facts: PageFacts, add: Add) {
  const { live, sections } = facts;
  const main = faultOf(facts);
  if (sections?.biggestFall) {
    const { from, to, before, after } = sections.biggestFall;
    add({
      id: "sections:fall",
      stage: "look",
      title: `People lose interest at "${from}"`,
      detail: `${pct(before)} get that far, and only ${pct(after)} go on to "${to}".`,
      evidence: sections.sections.map(
        (s) =>
          `${s.name}: ${pct(s.reach)} reach it, ${pct(s.left)} leave there`,
      ),
      fixes: [
        `Shorten or cut "${from}", or move what matters below it above it.`,
        "End each section with a reason or a button to go on.",
      ],
      lost: main?.verdict === "page" ? main.lost : null,
      confidence: main?.verdict === "page" ? "strong" : "likely",
    });
  }
  if (sections && live && live.read.buttons.length > 0) {
    const pressed = new Set(sections.clicks.map((c) => c.name.toLowerCase()));
    const [button] = live.read.buttons;
    const share =
      sections.clicks.find(
        (c) => c.name.toLowerCase() === button?.toLowerCase(),
      )?.share ?? 0;
    if (button && (!pressed.has(button.toLowerCase()) || share < 0.01))
      add({
        id: "sections:button",
        stage: "look",
        title: `Hardly anyone presses "${button}"`,
        detail: `${pct(share)} of visits press the first main button.`,
        evidence: sections.clicks
          .slice(0, 5)
          .map((c) => `"${c.name}": ${pct(c.share)}`),
        fixes: [
          'Say what they get, not what they do: "Get my quote" instead of "Submit".',
          "Keep it visible without scrolling, with one clear button per screen.",
        ],
        confidence: "likely",
      });
  }
}

function decide(facts: PageFacts, add: Add) {
  const { live, offer } = facts;
  const main = faultOf(facts);
  if (live?.read.inStock === false)
    add({
      id: "offer:stock",
      stage: "decide",
      title: "The product shows as out of stock",
      detail: "Visitors can't buy it, whatever else you change.",
      evidence: [],
      fixes: [
        "Restock it, or pause its ads and link to the closest one in stock.",
      ],
      lost: main?.lost ?? null,
      confidence: "strong",
    });
  if (offer?.dearerBy != null && offer.dearerBy > 0.1 && live)
    add({
      id: "offer:price",
      stage: "decide",
      title: `You cost ${pct(offer.dearerBy)} more than the pages people compare you with`,
      detail: `${live.read.currency ?? ""} ${int(live.read.price ?? 0)} against ${int(offer.rivalPrice ?? 0)} in the middle of ${offer.rivals} rivals.`,
      evidence: [],
      fixes: [
        "Say next to the price what makes it worth more.",
        "Or test a lower price, a bundle or free delivery.",
      ],
      confidence: "likely",
    });
  if (offer && offer.missing.length > 0)
    add({
      id: "offer:missing",
      stage: "decide",
      title: "Rivals answer doubts this page leaves open",
      detail: `At least half of ${offer.rivals} rivals show these and you don't: ${list(offer.missing)}.`,
      evidence:
        offer.ahead.length > 0
          ? [`You show and most of them don't: ${list(offer.ahead)}.`]
          : [],
      fixes: [
        "If you offer it, say so next to the main button. If you don't, decide whether to.",
      ],
      confidence: "likely",
    });
  else if (live && !offer) {
    const absent = EXPECTED[facts.siteType].filter(
      (s) => !live.read.signals.includes(s),
    );
    if (absent.length > 0)
      add({
        id: "offer:basics",
        stage: "decide",
        title: "The page leaves common doubts open",
        detail: `We couldn't find ${list(absent)} on it.`,
        evidence: ["Add two or three rival pages below for a real comparison."],
        fixes: ["Add the ones that are true for you near the main button."],
        confidence: "check",
      });
  }
}

function act(facts: PageFacts, add: Add) {
  const { live, sections, form } = facts;
  if (form && form.starts >= 20 && form.submits / form.starts < 0.3)
    add({
      id: "form:giveup",
      stage: "act",
      title: "People start the form and give up",
      detail: `${int(form.submits)} of ${int(form.starts)} send it.${sections?.fields[0] ? ` Most stop at "${sections.fields[0].name}".` : ""}`,
      evidence: [
        ...(live?.read.formFields
          ? [`The form asks for ${live.read.formFields} things.`]
          : []),
        ...(sections?.fields ?? []).map(
          (f) => `Stopped at "${f.name}": ${int(f.sessions)} visits`,
        ),
      ],
      fixes: [
        "Remove that field, make it optional or explain why you ask.",
        "Ask for the rest after they have sent the first part.",
      ],
      confidence: "strong",
    });
  else if (live?.read.formFields && live.read.formFields > 6)
    add({
      id: "form:long",
      stage: "act",
      title: `The form asks for ${live.read.formFields} things`,
      detail: "Every extra field costs some people.",
      evidence: [],
      fixes: ["Keep what you need to reply, and ask the rest later."],
      confidence: "check",
    });
}

export function pageCauses(facts: PageFacts): Cause[] {
  const { url, lcpMs } = facts;
  const causes: Cause[] = [];
  const add: Add = (cause) => causes.push({ url, lost: null, ...cause });
  arrive(facts, add);
  look(facts, add);
  decide(facts, add);
  act(facts, add);
  return rankCauses([
    ...causes,
    ...behaviourCauses(facts.behaviour),
    ...speedCauses({
      slowPages: lcpMs === null ? [] : [{ page: url, lcpMs }],
    }),
  ]);
}
