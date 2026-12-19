import type { Effect, HalfSplit } from "./readout";
import { sessionsNeeded, smallestDetectable } from "./stats";
import type { Verdict, VerdictInput } from "./verdict";

// Building blocks for the verdict: how to read one effect, what the guardrails
// say, how confident to sound, and what extra days or money mean.

export const pct = (value: number, digits = 1) =>
  `${value > 0 ? "+" : ""}${(value * 100).toFixed(digits)}%`;

export function goodDirection(effect: Effect): number | null {
  if (effect.metric === "position") {
    return effect.positionDelta === null ? null : -effect.positionDelta;
  }
  return effect.lift ? effect.lift.lift : null;
}

export function beatsNoise(effect: Effect): boolean | null {
  if (effect.placebos.length < 2) return null;
  const swing = Math.max(...effect.placebos.map((v) => Math.abs(v)));
  const seen =
    effect.metric === "position"
      ? Math.abs(effect.positionDelta ?? 0)
      : Math.abs(effect.lift?.lift ?? 0);
  return seen > swing;
}

export function rangeExcludesZero(effect: Effect): "up" | "down" | null {
  if (!effect.lift) return null;
  if (effect.lift.low > 0) return "up";
  if (effect.lift.high < 0) return "down";
  return null;
}

export type Reading = {
  // Meaningful in the good direction / bad direction, past the target.
  sure: "good" | "bad" | null;
  // Moving that way but not yet convincing.
  leaning: "good" | "bad" | null;
};

export function readEffect(effect: Effect, target: number): Reading {
  const move = goodDirection(effect);
  if (move === null) return { sure: null, leaning: null };
  const noise = beatsNoise(effect);
  const targetSize = effect.metric === "position" ? target : target / 100;
  if (effect.metric === "position") {
    const clear =
      noise === true || (noise === null && Math.abs(move) >= targetSize);
    if (clear && move >= targetSize) return { sure: "good", leaning: null };
    if (clear && move <= -targetSize) return { sure: "bad", leaning: null };
    return {
      sure: null,
      leaning: move > 0 ? "good" : move < 0 ? "bad" : null,
    };
  }
  const side = rangeExcludesZero(effect);
  const outside = noise !== false;
  if (side === "up" && outside && move >= targetSize) {
    return { sure: "good", leaning: null };
  }
  if (side === "down" && outside && -move >= Math.min(targetSize, 0.05)) {
    return { sure: "bad", leaning: null };
  }
  return { sure: null, leaning: move > 0 ? "good" : move < 0 ? "bad" : null };
}

export function describe(effect: Effect): string {
  if (effect.metric === "position") {
    if (effect.positionDelta === null) return "No position data in one window.";
    const d = effect.positionDelta;
    return `Average position moved ${d > 0 ? "+" : ""}${d.toFixed(1)} (${d < 0 ? "better" : d > 0 ? "worse" : "flat"})${effect.hasControl ? " relative to the control pages" : ""}.`;
  }
  if (!effect.lift)
    return "One window had no events, so there is nothing to compare.";
  const l = effect.lift;
  return `${pct(l.lift)} ${effect.hasControl ? "against the control pages" : "before to after"} (likely between ${pct(l.low)} and ${pct(l.high)}).`;
}

export function guardrailNotes(guardrails: Effect[]): {
  breached: string[];
  watch: string[];
} {
  const breached: string[] = [];
  const watch: string[] = [];
  for (const g of guardrails) {
    if (!g.lift) continue;
    const name =
      g.metric === "clicks"
        ? "Search clicks"
        : g.metric === "engagement_rate"
          ? "Engaged visits"
          : g.metric === "sessions"
            ? "Visits"
            : g.metric;
    if (g.lift.high < 0 && g.lift.lift <= -0.15) {
      breached.push(
        `${name} fell ${pct(g.lift.lift)} (range ${pct(g.lift.low)} to ${pct(g.lift.high)}).`,
      );
    } else if (g.lift.lift <= -0.1) {
      watch.push(`${name} is down ${pct(g.lift.lift)}, not yet beyond doubt.`);
    }
  }
  return { breached, watch };
}

export function confidenceOf(
  input: VerdictInput,
  noise: boolean | null,
  powered: boolean,
): Verdict["confidence"] {
  let points = 0;
  if (input.primary.hasControl && input.controlPagesWithData >= 3) points += 2;
  else if (input.primary.hasControl) points += 1;
  if (noise !== null) points += 1;
  if (input.confounds.pages + input.confounds.siteWide === 0) points += 1;
  if (powered) points += 1;
  if (input.windowDays % 7 === 0) points += 1;
  return points >= 5 ? "high" : points >= 3 ? "medium" : "low";
}

export function moneyFor(input: VerdictInput): Verdict["money"] {
  const { primary, valuePerConversion } = input;
  if (
    input.metric !== "conversion_rate" ||
    !valuePerConversion ||
    !primary.lift ||
    primary.test.after.sessions <= 0
  ) {
    return null;
  }
  const rateNow = primary.test.after.keyEvents / primary.test.after.sessions;
  const monthlySessions =
    (primary.test.after.sessions / primary.test.after.days) * 30;
  const extra = (lift: number) =>
    rateNow * (1 - 1 / (1 + lift)) * monthlySessions * valuePerConversion;
  return {
    perMonth: extra(primary.lift.lift),
    low: extra(primary.lift.low),
    high: extra(primary.lift.high),
  };
}

export function powerFor(
  input: VerdictInput,
  target: number,
): Verdict["power"] {
  const { primary } = input;
  if (
    input.metric !== "conversion_rate" &&
    input.metric !== "engagement_rate"
  ) {
    return null;
  }
  const sessions = primary.test.after.sessions;
  const before = primary.test.before;
  if (before.sessions <= 0) return null;
  const events =
    input.metric === "conversion_rate" ? before.keyEvents : before.engaged;
  const rate = events / before.sessions;
  const arms = primary.hasControl ? 4 : 2;
  const needed = sessionsNeeded({
    rate,
    effect: target / 100,
    dispersion: primary.dispersion,
    arms,
  });
  if (needed === null) return null;
  const perDay =
    primary.test.after.days > 0 ? sessions / primary.test.after.days : 0;
  const smallest = smallestDetectable({
    rate,
    sessions,
    dispersion: primary.dispersion,
    arms,
  });
  return {
    sessionsNeeded: needed,
    sessionsSeen: sessions,
    daysMore:
      perDay > 0 ? Math.max(0, Math.ceil((needed - sessions) / perDay)) : null,
    smallestDetectablePct: smallest === null ? null : smallest * 100,
  };
}

export function fading(halves: HalfSplit | null): boolean {
  if (!halves || halves.first === null || halves.second === null) return false;
  return halves.first > 0.05 && halves.second < halves.first * 0.5;
}
