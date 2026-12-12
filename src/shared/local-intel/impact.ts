import type { LocalBaseline } from "@/shared/seo-tasks/types";
import type { KeywordDiagnosis } from "./diagnose";
import type { CheckPoint } from "./visibility";

// Did a local task work? Map results move slowly and noisily, so a verdict is
// only given after two weeks AND a check that was run after the task was done.
// Without both we say what's missing instead of guessing.

export const LOCAL_WAIT_DAYS = 14;
const DAY = 86_400_000;
const MOVE = 5;

type Reading = { score: number; top3Share: number; at: string };

function readingFor(
  keyword: string | null,
  diagnoses: KeywordDiagnosis[],
  trend: CheckPoint[],
): Reading | null {
  if (keyword) {
    const d = diagnoses.find((x) => x.keyword === keyword);
    return d
      ? { score: d.metrics.score, top3Share: d.metrics.top3Share, at: d.at }
      : null;
  }
  const last = trend.at(-1);
  return last
    ? { score: last.score, top3Share: last.top3Share, at: last.at }
    : null;
}

/** The numbers to remember on the day a local task is marked done. */
export function localBaseline(input: {
  trackerId: string;
  keyword: string | null;
  diagnoses: KeywordDiagnosis[];
  trend: CheckPoint[];
}): LocalBaseline | null {
  const now = readingFor(input.keyword, input.diagnoses, input.trend);
  if (!now) return null;
  return {
    trackerId: input.trackerId,
    keyword: input.keyword,
    score: now.score,
    top3Share: now.top3Share,
    at: now.at,
  };
}

export type LocalImpact =
  | { ready: false; reason: "wait"; daysLeft: number }
  | { ready: false; reason: "scan" }
  | {
      ready: true;
      scoreChange: number;
      top3Change: number;
      verdict: "up" | "down" | "flat";
      note: string;
    };

export function localImpact(input: {
  baseline: LocalBaseline;
  doneAt: string;
  diagnoses: KeywordDiagnosis[];
  trend: CheckPoint[];
  now: Date;
}): LocalImpact {
  const { baseline } = input;
  const days = (input.now.getTime() - new Date(input.doneAt).getTime()) / DAY;
  if (days < LOCAL_WAIT_DAYS) {
    return {
      ready: false,
      reason: "wait",
      daysLeft: Math.ceil(LOCAL_WAIT_DAYS - days),
    };
  }
  const reading = readingFor(baseline.keyword, input.diagnoses, input.trend);
  if (!reading || reading.at <= baseline.at)
    return { ready: false, reason: "scan" };
  const scoreChange = reading.score - baseline.score;
  const top3Change = Math.round((reading.top3Share - baseline.top3Share) * 100);
  const verdict =
    scoreChange >= MOVE ? "up" : scoreChange <= -MOVE ? "down" : "flat";
  const where = baseline.keyword ? `"${baseline.keyword}"` : "the location";
  const note =
    verdict === "flat"
      ? `Visibility for ${where} hasn't moved much (${scoreChange >= 0 ? "+" : ""}${scoreChange} points). Map results are noisy: check once more before drawing a line.`
      : `Visibility for ${where} went ${verdict} ${Math.abs(scoreChange)} points, and top-3 share ${top3Change >= 0 ? "+" : ""}${top3Change} points.`;
  return { ready: true, scoreChange, top3Change, verdict, note };
}
