import { int, pct } from "./stats";
import type { Behaviour, Cause, SiteFacts } from "./types";

// What Clarity and Google's speed test say about a page, turned into causes.

/** Shares of visits above which Clarity's signals are worth a person's time. */
const BEHAVIOUR_LIMITS = {
  dead: 0.1,
  rage: 0.03,
  quickBack: 0.15,
  scriptError: 0.05,
  scrollDepth: 0.35,
} as const;
const MIN_CLARITY_VISITS = 50;

export function behaviourCauses(rows: Behaviour[]): Cause[] {
  const L = BEHAVIOUR_LIMITS;
  return rows
    .filter((b) => b.sessions >= MIN_CLARITY_VISITS)
    .flatMap((b): Cause[] => {
      const cause = (
        kind: string,
        part: Pick<Cause, "stage" | "title" | "detail" | "fixes">,
      ): Cause => ({
        id: `clarity:${kind}:${b.page}`,
        evidence: [`Clarity, ${int(b.sessions)} visits`],
        url: b.page,
        lost: null,
        confidence: "likely",
        ...part,
      });
      return [
        ...(b.scriptError >= L.scriptError
          ? [
              cause("error", {
                stage: "act",
                title: `${b.page} breaks for some visitors`,
                detail: `${pct(b.scriptError)} of visits hit a script error. If it hits the cart or form, they can't finish.`,
                fixes: [
                  "Filter Clarity recordings by JavaScript errors on this page and pass the error to your developer.",
                ],
              }),
            ]
          : []),
        ...(b.rage >= L.rage || b.dead >= L.dead
          ? [
              cause("clicks", {
                stage: "act",
                title: `People press things on ${b.page} that don't respond`,
                detail: `Dead clicks in ${pct(b.dead)} of visits, angry repeated clicks in ${pct(b.rage)}.`,
                fixes: [
                  "Open the click map in Clarity and look for pictures, prices or headings people expect to open.",
                  "Make them links, or make them stop looking like buttons.",
                ],
              }),
            ]
          : []),
        ...(b.quickBack >= L.quickBack
          ? [
              cause("back", {
                stage: "arrive",
                title: `${b.page} isn't what people expected to find`,
                detail: `${pct(b.quickBack)} of visits go straight back to the page before.`,
                fixes: [
                  "Make the link or ad that leads here say what the page really is.",
                ],
              }),
            ]
          : []),
        ...(b.scrollDepth !== null && b.scrollDepth < L.scrollDepth
          ? [
              cause("scroll", {
                stage: "look",
                title: `Most people never see the lower part of ${b.page}`,
                detail: `They get ${pct(b.scrollDepth)} of the way down on average.`,
                fixes: [
                  "Move the price, proof and main button above that point.",
                ],
              }),
            ]
          : []),
      ];
    });
}

const SLOW_LCP_MS = 4000;

export function speedCauses(facts: Pick<SiteFacts, "slowPages">): Cause[] {
  return facts.slowPages
    .filter((p) => p.lcpMs > SLOW_LCP_MS)
    .slice(0, 3)
    .map((p) => ({
      id: `speed:${p.page}`,
      stage: "look",
      title: `${p.page} is slow on a phone`,
      detail: `The main content takes ${(p.lcpMs / 1000).toFixed(1)} seconds to show. Google calls anything over 4 poor, and people leave before they see the offer.`,
      evidence: ["Google PageSpeed, phone test"],
      fixes: ["Open Page speed for the biggest fix on this page."],
      url: p.page,
      lost: null,
      confidence: "likely",
    }));
}
