import type { ExperimentMetric } from "@/types/schemas/seoLab";
import type { Effect, HalfSplit } from "./readout";
import {
  beatsNoise,
  confidenceOf,
  describe,
  fading,
  guardrailNotes,
  moneyFor,
  powerFor,
  readEffect,
} from "./verdictParts";

// Turns a readout into a recommendation a team can act on. It is a reading of
// the evidence against a target the team set before the change shipped, not a
// verdict from a randomized test, and it says so in the caveats.

export const DEFAULT_TARGETS: Record<ExperimentMetric, number> = {
  clicks: 10,
  impressions: 10,
  position: 1,
  conversion_rate: 10,
  engagement_rate: 5,
};

export const METRIC_LABELS: Record<ExperimentMetric, string> = {
  clicks: "Search clicks",
  impressions: "Search impressions",
  position: "Average position",
  conversion_rate: "Key events per visit",
  engagement_rate: "Engaged visits",
};

export type VerdictKind =
  | "unreliable"
  | "too_early"
  | "keep_running"
  | "extend"
  | "ship"
  | "rollback"
  | "no_effect"
  | "guardrail";

export type Verdict = {
  kind: VerdictKind;
  tone: "good" | "bad" | "neutral";
  headline: string;
  // The number, in a sentence.
  summary: string;
  reasons: string[];
  actions: string[];
  caveats: string[];
  confidence: "high" | "medium" | "low";
  power: {
    sessionsNeeded: number;
    sessionsSeen: number;
    daysMore: number | null;
    smallestDetectablePct: number | null;
  } | null;
  money: { perMonth: number; low: number; high: number } | null;
};

export type VerdictInput = {
  metric: ExperimentMetric;
  primary: Effect;
  guardrails: Effect[];
  windowDays: number;
  afterDays: number;
  complete: boolean;
  // Percent for lift metrics, positions for position. null = default.
  targetEffect: number | null;
  controlPagesWithData: number;
  testPagesWithData: number;
  testPageCount: number;
  // Other logged changes inside the span that touch the same pages or the site.
  confounds: { pages: number; siteWide: number };
  halves: HalfSplit | null;
  baselineCovered: boolean;
  valuePerConversion: number | null;
};

export function decide(input: VerdictInput): Verdict {
  const target = input.targetEffect ?? DEFAULT_TARGETS[input.metric];
  const label = METRIC_LABELS[input.metric];
  const caveats: string[] = [
    "Not a randomized test: pages were not split by chance, so this is strong evidence, not proof.",
  ];
  const reasons: string[] = [];
  const base = {
    caveats,
    reasons,
    power: powerFor(input, target),
    money: moneyFor(input),
  };

  if (!input.baselineCovered) {
    return {
      ...base,
      kind: "unreliable",
      tone: "neutral",
      headline: "Not enough history to read this yet",
      summary: "The days before the change are not all stored yet.",
      actions: [
        "Wait for the history fill to finish (it runs every few minutes), then reopen this.",
      ],
      confidence: "low",
    };
  }
  if (input.afterDays < 7) {
    return {
      ...base,
      kind: "too_early",
      tone: "neutral",
      headline: "Too early to read",
      summary: `Only ${input.afterDays} settled day${input.afterDays === 1 ? "" : "s"} since the change.`,
      actions: [
        "Leave the page alone. Changing it again now would muddy the result.",
        `Check back after ${input.windowDays} days (${Math.max(0, input.windowDays - input.afterDays)} to go).`,
      ],
      confidence: "low",
    };
  }

  const reading = readEffect(input.primary, target);
  const noise = beatsNoise(input.primary);
  const guard = guardrailNotes(input.guardrails);
  const power = base.power;
  const powered = power
    ? power.sessionsSeen >= power.sessionsNeeded
    : input.complete;
  const confidence = confidenceOf(input, noise, powered);
  const summary = `${label}: ${describe(input.primary)}`;

  if (!input.primary.hasControl) {
    caveats.push(
      "No control pages: a site-wide swing (season, campaign, update) would look like an effect.",
    );
  }
  if (input.primary.hasControl && input.controlPagesWithData < 3) {
    caveats.push(
      "Fewer than 3 control pages have data, so the comparison is thin.",
    );
  }
  if (input.confounds.siteWide > 0) {
    caveats.push(
      `${input.confounds.siteWide} site-wide change(s) were logged in this span and touch every page.`,
    );
  }
  if (input.confounds.pages > 0) {
    caveats.push(
      `${input.confounds.pages} other change(s) on these pages were logged in this span.`,
    );
  }
  if (noise === null) {
    caveats.push(
      "Not enough earlier history to measure the normal swing, so the 'bigger than usual' check was skipped.",
    );
  } else if (!noise) {
    caveats.push(
      "The change is no bigger than the swings these pages show when nothing changes.",
    );
  }
  if (input.windowDays % 7 !== 0) {
    caveats.push(
      "The window is not whole weeks, so weekday mix can tilt the numbers.",
    );
  }
  if (input.testPagesWithData < input.testPageCount) {
    caveats.push(
      `${input.testPageCount - input.testPagesWithData} test page(s) have no data in the windows.`,
    );
  }
  for (const w of guard.watch) caveats.push(w);

  if (guard.breached.length > 0 && reading.sure !== "bad") {
    return {
      ...base,
      kind: "guardrail",
      tone: "bad",
      headline:
        reading.sure === "good"
          ? "Better on the target, worse elsewhere"
          : "A side effect needs a look",
      summary,
      reasons: guard.breached,
      actions: [
        "Do not roll this out yet.",
        "Find where the loss comes from (device, channel, page) before deciding.",
        "If the loss is real, revert or rework the change and re-run.",
      ],
      confidence,
    };
  }

  if (reading.sure === "bad") {
    return {
      ...base,
      kind: "rollback",
      tone: "bad",
      headline: input.complete ? "Roll it back" : "Early sign it is hurting",
      summary,
      reasons: ["The drop is outside the normal swing for these pages."],
      actions: input.complete
        ? [
            "Revert the change on the test pages.",
            "Write down why it likely failed so the same idea is not retried blindly.",
          ]
        : [
            "Consider reverting now if the loss is costing leads; waiting adds data but also loss.",
            "Otherwise let the window finish before calling it.",
          ],
      confidence,
    };
  }

  if (reading.sure === "good") {
    const watchFade = fading(input.halves);
    if (watchFade) {
      caveats.push(
        "The lift was stronger in the first half than the second. Novelty can fade, so re-check in 2 to 4 weeks after rolling out.",
      );
    }
    if (!input.complete) {
      return {
        ...base,
        kind: "keep_running",
        tone: "good",
        headline: "Looking good. Let the window finish",
        summary,
        reasons: [
          "Stopping the moment a result looks good inflates false wins.",
        ],
        actions: [
          `Wait until day ${input.windowDays} (${Math.max(0, input.windowDays - input.afterDays)} to go), then read this again.`,
        ],
        confidence,
      };
    }
    return {
      ...base,
      kind: "ship",
      tone: "good",
      headline: "Win. Roll it out",
      summary,
      reasons: [
        "The lift clears the target you set and sits outside normal swings.",
      ],
      actions: [
        "Apply the same change to the control pages and other pages like the test pages.",
        watchFade
          ? "Re-measure 2 to 4 weeks after rollout to confirm it holds."
          : "Log the rollout as a change so the next test starts from a clean line.",
        "Record the result in the SEO Hypothesis Ledger.",
      ],
      confidence,
    };
  }

  if (!input.complete) {
    return {
      ...base,
      kind: "keep_running",
      tone: "neutral",
      headline:
        reading.leaning === "good"
          ? "Leaning positive, not proven"
          : reading.leaning === "bad"
            ? "Leaning negative, not proven"
            : "No clear movement yet",
      summary,
      reasons: ["The range of plausible results still includes no change."],
      actions: [
        `Keep the pages as they are until day ${input.windowDays} (${Math.max(0, input.windowDays - input.afterDays)} to go).`,
      ],
      confidence,
    };
  }

  if (!powered && power) {
    return {
      ...base,
      kind: "extend",
      tone: "neutral",
      headline: "Not enough traffic to tell",
      summary,
      reasons: [
        `At this traffic the smallest change that can be seen is about ${power.smallestDetectablePct?.toFixed(0) ?? "?"}%, above your ${target}% target.`,
      ],
      actions: [
        power.daysMore !== null
          ? `Run about ${power.daysMore} more days (needs ${power.sessionsNeeded.toLocaleString()} visits, has ${power.sessionsSeen.toLocaleString()}).`
          : "Add more test pages with similar content so the sample grows faster.",
        "Or test a bolder change: small tweaks on low-traffic pages rarely reach a clear answer.",
      ],
      confidence,
    };
  }

  return {
    ...base,
    kind: "no_effect",
    tone: "neutral",
    headline: "No meaningful effect",
    summary,
    reasons: [
      "There was enough traffic to see a change of the size you cared about, and it did not show.",
    ],
    actions: [
      "Keep whichever version is simpler to maintain.",
      "Log it as a result: a clean 'no' is worth knowing.",
      "Try a bolder hypothesis next: a different offer, form or page layout rather than wording.",
    ],
    confidence,
  };
}
