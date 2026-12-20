// Rolls many profiles' scores into the few numbers a brand with hundreds of
// stores needs: how many are scored, the average, and how many are weak.

import { scoreTrend, type ScorePoint } from "./scoreTrend";

const WEAK_BELOW = 60;

export type ScoreSummary = {
  total: number;
  scored: number;
  average: number | null;
  weak: number;
};

const mean = (values: number[]): number | null =>
  values.length === 0
    ? null
    : Math.round(values.reduce((s, v) => s + v, 0) / values.length);

export function summarizeScores(
  profiles: Array<{ history: ScorePoint[] }>,
): ScoreSummary {
  const trends = profiles.map((p) => scoreTrend(p.history));
  const latest = trends.flatMap((t) => (t.latest ? [t.latest.score] : []));
  return {
    total: profiles.length,
    scored: latest.length,
    average: mean(latest),
    weak: latest.filter((score) => score < WEAK_BELOW).length,
  };
}

/** The average of the latest scores, over the profiles that also have a month-old one. */
export function averageChange(
  profiles: Array<{ history: ScorePoint[] }>,
): number | null {
  const both = profiles
    .map((p) => scoreTrend(p.history))
    .filter((t) => t.latest && t.monthAgo);
  if (both.length === 0) return null;
  const now = mean(both.flatMap((t) => (t.latest ? [t.latest.score] : [])));
  const then = mean(
    both.flatMap((t) => (t.monthAgo ? [t.monthAgo.score] : [])),
  );
  return now === null || then === null ? null : now - then;
}
