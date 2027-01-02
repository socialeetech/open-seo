import { int, pct, rate, shortfall, sumBy } from "./stats";
import type { Cause, FunnelStep, SiteFacts, SourceFunnel } from "./types";

// Where each source loses its people, next to everyone else. An ad that brings
// people who never look around needs another audience; one whose people look and
// don't buy needs another offer or page.

/** Sources differ. Only a rate well under the others' counts. */
const WELL_UNDER = 0.7;
const MIN_VISITS = 50;
const MAX_CAUSES = 4;

type Stage = {
  label: string;
  /** Visits that could have reached it, and those that did. */
  from: (f: SourceFunnel) => number;
  to: (f: SourceFunnel) => number;
  kind: "leave" | "look" | "want" | "finish";
};

const visits = (f: SourceFunnel) => f.sessions;

/** "Buy now" skips the cart, so checkouts count from product views. */
function stagesOf(steps: FunnelStep[]): Stage[] {
  const names = steps.slice(1).map((s) => s.event);
  const at = (event: string) => (f: SourceFunnel) =>
    f.steps[names.indexOf(event)] ?? 0;
  const all: Array<Stage & { needs: string[] }> = [
    {
      label: "stay",
      from: visits,
      to: (f) => f.engaged,
      kind: "leave",
      needs: [],
    },
    {
      label: "look at a product",
      from: visits,
      to: at("view_item"),
      kind: "look",
      needs: ["view_item"],
    },
    {
      label: "add to the cart",
      from: at("view_item"),
      to: at("add_to_cart"),
      kind: "want",
      needs: ["view_item", "add_to_cart"],
    },
    {
      label: "start a form",
      from: visits,
      to: at("form_start"),
      kind: "want",
      needs: ["form_start"],
    },
    {
      label: "pay after starting checkout",
      from: at("begin_checkout"),
      to: at("purchase"),
      kind: "finish",
      needs: ["begin_checkout", "purchase"],
    },
    {
      label: "send the form they started",
      from: at("form_start"),
      to: at("goal"),
      kind: "finish",
      needs: ["form_start", "goal"],
    },
  ];
  return all.filter((s) => s.needs.every((n) => names.includes(n)));
}

const STAGE = {
  leave: "arrive",
  look: "look",
  want: "decide",
  finish: "act",
} as const;

const SAYS = {
  leave:
    "They go before doing anything, so it is the wrong people or the wrong first screen.",
  look: "They stay but don't get to what you sell.",
  want: "They look and don't want it at this price, from this page or right now.",
  finish: "They want it and something stops them at the last step.",
} as const;

function fixesFor(source: string, kind: Stage["kind"]): string[] {
  const ad = source.endsWith("ads") || source.endsWith("Ads");
  if (kind === "leave")
    return ad
      ? [
          "Compare placements in the ad account and switch off the ones people leave fastest.",
          "Make the first screen repeat the ad: same product, same picture, same price.",
        ]
      : ["Check what the link that brings them promises, and open with that."];
  if (kind === "look")
    return [
      ad
        ? "Send the ad to the exact product it shows, not to a list."
        : "Link straight to products from the pages they land on.",
    ];
  if (kind === "want")
    return [
      ad
        ? "Say the price and the offer in the ad, so only people fine with it click."
        : "Show price, delivery, returns and reviews next to the main button.",
      "Give first-time visitors a reason to act today, such as a first-order offer near the price.",
    ];
  return ["Go through that last step yourself the way these visitors arrive."];
}

export function sourceCauses(facts: SiteFacts): Cause[] {
  const stages = stagesOf(facts.steps);
  const last = facts.steps.at(-1)?.total ?? 0;
  return facts.sourceFunnels
    .filter((f) => f.sessions >= MIN_VISITS && f.source !== "Unknown")
    .flatMap((f): Cause[] => {
      const others = facts.sourceFunnels.filter((o) => o !== f);
      for (const stage of stages) {
        const usual = rate(sumBy(others, stage.to), sumBy(others, stage.from));
        const from = stage.from(f);
        const got = stage.to(f);
        if (usual === null) continue;
        const gap = shortfall(got, from * usual * WELL_UNDER);
        if (gap === null) continue;
        const reached = sumBy(facts.sourceFunnels, stage.to);
        const lost = reached > 0 ? gap * (last / reached) : 0;
        return [
          {
            id: `source:${f.source}`,
            stage: STAGE[stage.kind],
            title: `${f.source} visitors rarely ${stage.label}`,
            detail: `${pct(rate(got, from))} do, against ${pct(usual)} from everywhere else. ${SAYS[stage.kind]}`,
            evidence: [
              `${int(f.sessions)} visits, ${int(f.engaged)} stayed`,
              ...facts.steps
                .slice(1)
                .map((s, i) => `${s.label}: ${int(f.steps[i] ?? 0)}`),
            ],
            fixes: fixesFor(f.source, stage.kind),
            url: null,
            lost: lost >= 1 ? lost : null,
            confidence: "strong",
          },
        ];
      }
      return [];
    })
    .slice(0, MAX_CAUSES);
}
