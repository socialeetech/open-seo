import type {
  Effect,
  MeasureMetric,
  Totals,
} from "@/shared/experiments/readout";
import { positionOf } from "@/shared/experiments/readout";

export const fmtLift = (value: number | null | undefined) =>
  value === null || value === undefined
    ? "n/a"
    : `${value > 0 ? "+" : ""}${(value * 100).toFixed(1)}%`;

export const fmtPosition = (value: number | null) =>
  value === null ? "n/a" : value.toFixed(1);

export const fmtCount = (value: number) =>
  Math.round(value).toLocaleString("en-IN");

export const fmtMoney = (value: number) =>
  `${value < 0 ? "-" : ""}${Math.abs(Math.round(value)).toLocaleString("en-IN")}`;

/** One window's value for the metric, written the way a person reads it. */
export function windowValue(metric: MeasureMetric, totals: Totals): string {
  switch (metric) {
    case "conversion_rate":
      return totals.sessions > 0
        ? `${((totals.keyEvents / totals.sessions) * 100).toFixed(2)} per 100 visits (${fmtCount(totals.keyEvents)} of ${fmtCount(totals.sessions)})`
        : "no visits";
    case "engagement_rate":
      return totals.sessions > 0
        ? `${((totals.engaged / totals.sessions) * 100).toFixed(1)}% engaged (${fmtCount(totals.engaged)} of ${fmtCount(totals.sessions)})`
        : "no visits";
    case "clicks":
      return `${fmtCount(totals.clicks)} clicks (${(totals.clicks / totals.days).toFixed(1)} a day)`;
    case "impressions":
      return `${fmtCount(totals.impressions)} impressions (${fmtCount(totals.impressions / totals.days)} a day)`;
    case "sessions":
      return `${fmtCount(totals.sessions)} visits (${(totals.sessions / totals.days).toFixed(1)} a day)`;
    case "position":
      return `position ${fmtPosition(positionOf(totals))}`;
  }
}

/** The headline number for an effect: the lift, or the position change. */
export function effectText(effect: Effect): string {
  if (effect.metric === "position") {
    const d = effect.positionDelta;
    return d === null ? "n/a" : `${d > 0 ? "+" : ""}${d.toFixed(1)} positions`;
  }
  return effect.lift
    ? `${fmtLift(effect.lift.lift)} (likely ${fmtLift(effect.lift.low)} to ${fmtLift(effect.lift.high)})`
    : "n/a";
}

export const GUARDRAIL_NAMES: Record<MeasureMetric, string> = {
  clicks: "Search clicks",
  impressions: "Search impressions",
  position: "Average position",
  conversion_rate: "Key events per visit",
  engagement_rate: "Engaged visits",
  sessions: "Visits",
};

/** The biggest swing the same pages showed in earlier stretches with no change. */
export function normalSwing(effect: Effect): string | null {
  if (effect.placebos.length === 0) return null;
  const biggest = Math.max(...effect.placebos.map((v) => Math.abs(v)));
  return effect.metric === "position"
    ? `${biggest.toFixed(1)} positions`
    : `${(biggest * 100).toFixed(1)}%`;
}
