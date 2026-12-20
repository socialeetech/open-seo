// Compares a profile's newest saved score with the one from about a month
// before, for the dashboard's month on month view.

export type ScorePoint = { day: string; score: number };

const MONTH_DAYS = 30;
const MIN_GAP_DAYS = 20;
const DAY_MS = 86_400_000;

function dayNumber(day: string): number {
  return Math.round(new Date(`${day}T00:00:00Z`).getTime() / DAY_MS);
}

export function scoreTrend(history: ScorePoint[]): {
  latest: ScorePoint | null;
  monthAgo: ScorePoint | null;
  change: number | null;
} {
  const latest = history.at(-1) ?? null;
  if (!latest) return { latest: null, monthAgo: null, change: null };
  const target = dayNumber(latest.day) - MONTH_DAYS;
  let best: ScorePoint | null = null;
  for (const point of history) {
    const gap = dayNumber(latest.day) - dayNumber(point.day);
    if (gap < MIN_GAP_DAYS) continue;
    if (
      best === null ||
      Math.abs(dayNumber(point.day) - target) <
        Math.abs(dayNumber(best.day) - target)
    )
      best = point;
  }
  return {
    latest,
    monthAgo: best,
    change: best ? latest.score - best.score : null,
  };
}
