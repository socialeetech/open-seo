import { sort } from "remeda";
import { conversionsText, int, pct, rate, shortfall, sumBy } from "./stats";
import type { Cause, FunnelStep, SiteFacts, SiteType } from "./types";
import { inUnits } from "./unit";

// Where in the funnel visits are lost: against the other device, against last
// month, and against what a healthy site rarely falls below.

/** From one step to the next, a share below this usually means trouble. Rules
 *  of thumb, and shown to people as such. */
const FLOORS: Record<
  SiteType,
  Record<string, { floor: number; reasons: string[] }>
> = {
  ecommerce: {
    view_item: {
      floor: 0.25,
      reasons: [
        "Show bestsellers and clear categories on the pages people land on.",
        "Send ads to the product itself, not to the home page.",
      ],
    },
    add_to_cart: {
      floor: 0.04,
      reasons: [
        "Put price, delivery time, returns and reviews next to the Add to cart button.",
        "Keep the button in view while people scroll on a phone.",
        "Compare price and offer with rivals under Offer vs rivals.",
      ],
    },
    begin_checkout: {
      floor: 0.35,
      reasons: [
        "Show the full cost, delivery included, before checkout.",
        "Make the checkout button the one clear next step in the cart.",
      ],
    },
    purchase: {
      floor: 0.35,
      reasons: [
        "Let people buy without an account.",
        "Offer the payment methods your buyers use, such as UPI, cards and cash on delivery.",
        "Place a test order on a phone and count the fields and errors.",
      ],
    },
  },
  leads: {
    user_engagement: {
      floor: 0.35,
      reasons: [
        "Say what you offer, for whom and the next step before any scrolling.",
        "Check the page's speed on a phone.",
      ],
    },
    form_start: {
      floor: 0.03,
      reasons: [
        "Put the form or a button to it near the top, and repeat it further down.",
        "Say what happens after they send it, and how soon you reply.",
      ],
    },
    goal: {
      floor: 0.3,
      reasons: [
        "Ask only for what you need to call back: name and phone are often enough.",
        "Show errors next to the field, and keep what was typed.",
      ],
    },
  },
};

/** The step pages are judged by: the sale, or the cart when sales are few. */
function judgedStep({ steps, unit }: SiteFacts) {
  if (unit.kind === "goal") return steps.at(-1);
  return unit.kind === "micro"
    ? steps.find((s) => s.event === "add_to_cart" || s.event === "form_start")
    : undefined;
}

function stepRates(steps: FunnelStep[]) {
  return steps.slice(1).flatMap((step, i) => {
    const before = steps[i];
    return before ? [{ step, before }] : [];
  });
}

function leakyStep(facts: SiteFacts): Cause[] {
  const last = facts.steps.at(-1);
  const leaks = stepRates(facts.steps).flatMap(({ step, before }) => {
    const rule = FLOORS[facts.siteType][step.event];
    const share = rate(step.total, before.total);
    if (!rule || share === null || share >= rule.floor) return [];
    if (shortfall(step.total, before.total * rule.floor) === null) return [];
    // People who would have gone on, at the pace the later steps run now.
    const onward = rate(last?.total ?? 0, step.total) ?? 0;
    const lost = (before.total * rule.floor - step.total) * onward;
    return [{ step, before, share, rule, lost }];
  });
  const [worst] = sort(leaks, (a, b) => b.lost - a.lost);
  if (!worst) return [];
  const { step, before, share, rule, lost } = worst;
  const early = step.event === "view_item" || step.event === "user_engagement";
  return [
    {
      id: `funnel:${step.event}`,
      stage: early
        ? "look"
        : step.event === "add_to_cart" || step.event === "form_start"
          ? "decide"
          : "act",
      title: `Most people are lost between "${before.label}" and "${step.label}"`,
      detail: `Only ${pct(share)} go on. Healthy sites rarely fall below ${pct(rule.floor)} here (a rule of thumb, not your own data).`,
      evidence: facts.steps.map((s) => `${s.label}: ${int(s.total)} visits`),
      fixes: rule.reasons,
      url: null,
      lost: lost >= 1 ? lost : null,
      confidence: "likely",
    },
  ];
}

/** Phones convert lower nearly everywhere; below this share something is off. */
const MOBILE_SHARE = 0.5;

function deviceGap(facts: SiteFacts): Cause[] {
  const [first] = facts.steps;
  const last = judgedStep(facts);
  if (!first || !last) return [];
  const desktop = rate(last.desktop, first.desktop);
  if (desktop === null || last.desktop < 10) return [];
  const lost = shortfall(last.mobile, first.mobile * desktop * MOBILE_SHARE);
  if (lost === null) return [];
  // The step where phones fall behind the most.
  const [gap] = sort(
    stepRates(facts.steps.slice(0, facts.steps.indexOf(last) + 1)).flatMap(
      ({ step, before }) => {
        const m = rate(step.mobile, before.mobile);
        const d = rate(step.desktop, before.desktop);
        return m !== null && d !== null && d > 0
          ? [{ step, before, m, d, ratio: m / d }]
          : [];
      },
    ),
    (a, b) => a.ratio - b.ratio,
  );
  return [
    {
      id: "device:mobile",
      stage: "act",
      title: `Phone visitors bring far fewer ${facts.unit.many} than desktop visitors`,
      detail: `${pct(rate(last.mobile, first.mobile))} on phones against ${pct(desktop)} on desktop.${gap ? ` Phones fall behind most at "${gap.step.label}": ${pct(gap.m)} go on, against ${pct(gap.d)} on desktop.` : ""}`,
      evidence: facts.steps.map(
        (s) => `${s.label}: ${int(s.mobile)} phone, ${int(s.desktop)} desktop`,
      ),
      fixes: [
        `Go all the way${gap ? ` to "${gap.step.label}"` : ""} on a real phone, on mobile data.`,
        "Look for buttons hidden by chat bubbles or cookie bars, tiny fields and the wrong keyboard.",
        "Watch a few phone recordings of that step in Clarity.",
      ],
      url: null,
      lost: lost * facts.unit.worth,
      confidence: "strong",
    },
  ];
}

const BROKEN_SHARE = 0.3;

function brokenBrowser(facts: SiteFacts): Cause[] {
  if (facts.unit.kind !== "goal") return [];
  return facts.browsers.flatMap((b) => {
    const peers = facts.browsers.filter(
      (o) => o.device === b.device && o.browser !== b.browser,
    );
    const usual = rate(
      sumBy(peers, (p) => p.conversions),
      sumBy(peers, (p) => p.sessions),
    );
    if (usual === null) return [];
    const expected = b.sessions * usual;
    const lost = shortfall(b.conversions, expected);
    if (lost === null || b.conversions > expected * BROKEN_SHARE) return [];
    return [
      {
        id: `browser:${b.device}:${b.browser}`,
        stage: "act" as const,
        title: `Something may be broken in ${b.browser} on ${b.device}`,
        detail: `${conversionsText(b.conversions)} from ${int(b.sessions)} visits. At the pace of other ${b.device} browsers it would be about ${int(expected)}.`,
        evidence: [
          `${b.browser}: ${pct(rate(b.conversions, b.sessions))}, others: ${pct(usual)}`,
        ],
        fixes: [
          `Finish a full ${facts.siteType === "ecommerce" ? "order" : "enquiry"} in ${b.browser} yourself.`,
          "If that is an app's built-in browser, check the form, payment and login open there.",
        ],
        url: null,
        lost,
        confidence: "strong" as const,
      },
    ];
  });
}

/** Fewer conversions than the month before, and whether visits explain it. */
function fellSinceLastMonth(facts: SiteFacts): Cause[] {
  const [first] = facts.steps;
  const last = judgedStep(facts);
  if (!first || !last || first.previous === 0) return [];
  const lost = shortfall(last.total, last.previous);
  if (lost === null) return [];
  const before = last.previous / first.previous;
  const now = rate(last.total, first.total) ?? 0;
  const visits = first.total / first.previous - 1;
  if (now >= before * 0.9)
    return [
      {
        id: "trend:visits",
        stage: "arrive",
        title: `Fewer people came, so there were fewer ${facts.unit.many}. The site held up`,
        detail: `Visits changed ${pct(visits)} while the share that got there held (${pct(before)} to ${pct(now)}). Look at traffic first.`,
        evidence: [
          `Visits: ${int(first.previous)} to ${int(first.total)}`,
          `${inUnits(last.previous, facts.unit)} before, ${int(last.total)} now`,
        ],
        fixes: ["Check which source lost visits, in the table under Traffic."],
        url: null,
        lost: lost * facts.unit.worth,
        confidence: "strong",
      },
    ];
  const [broke] = sort(
    stepRates(facts.steps.slice(0, facts.steps.indexOf(last) + 1)).flatMap(
      ({ step, before: prior }) => {
        const was = rate(step.previous, prior.previous);
        const is = rate(step.total, prior.total);
        return was && is !== null ? [{ step, was, is, ratio: is / was }] : [];
      },
    ),
    (a, b) => a.ratio - b.ratio,
  );
  return [
    {
      id: "trend:rate",
      stage: "act",
      title: `A smaller share of visitors gets to ${facts.unit.many}${broke ? `, mostly at "${broke.step.label}"` : ""}`,
      detail: `${pct(before)} the period before, ${pct(now)} now.${broke ? ` At "${broke.step.label}", ${pct(broke.was)} used to go on and now ${pct(broke.is)} do.` : ""}`,
      evidence: facts.steps.map(
        (s) => `${s.label}: ${int(s.previous)} to ${int(s.total)}`,
      ),
      fixes: [
        "Look at what changed on that step: theme, app, price, stock or payment settings.",
        "Check the change log in SEO Lab for edits in that period.",
      ],
      url: null,
      lost: lost * facts.unit.worth,
      confidence: "strong",
    },
  ];
}

export const funnelCauses = (facts: SiteFacts): Cause[] => [
  ...fellSinceLastMonth(facts),
  ...leakyStep(facts),
  ...deviceGap(facts),
  ...brokenBrowser(facts),
];
