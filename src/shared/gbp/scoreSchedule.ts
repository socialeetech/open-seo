/** How often every linked Business Profile is re-scored automatically. */
export const SCORE_FREQUENCIES = ["monthly", "weekly", "off"] as const;
export type ScoreFrequency = (typeof SCORE_FREQUENCIES)[number];

/** Scoring reads Google, not a paid provider, so it can run on by default. */
export const DEFAULT_SCORE_FREQUENCY: ScoreFrequency = "monthly";

export const SCORE_FREQUENCY_LABELS: Record<ScoreFrequency, string> = {
  monthly: "Monthly, on the 1st",
  weekly: "Weekly, on Mondays",
  off: "Off (score by hand)",
};

const DAY_MS = 86_400_000;

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** The first day of the current round: the 1st of the month, or the Monday of
 *  the week. Dates are UTC so every server agrees on the day. */
export function cycleStart(
  frequency: ScoreFrequency,
  now: Date,
): string | null {
  if (frequency === "off") return null;
  if (frequency === "monthly") {
    return isoDay(
      new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)),
    );
  }
  const today = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  const sinceMonday = (now.getUTCDay() + 6) % 7;
  return isoDay(new Date(today - sinceMonday * DAY_MS));
}

/** The day the next round starts, after today's. */
export function nextCycleStart(
  frequency: ScoreFrequency,
  now: Date,
): string | null {
  const start = cycleStart(frequency, now);
  if (!start) return null;
  const from = new Date(`${start}T00:00:00Z`);
  if (frequency === "weekly")
    return isoDay(new Date(from.getTime() + 7 * DAY_MS));
  return isoDay(
    new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 1)),
  );
}

/** A round is a frequency plus its start day, so changing the frequency
 *  starts a fresh round. */
export function cycleKey(frequency: ScoreFrequency, now: Date): string | null {
  const start = cycleStart(frequency, now);
  return start ? `${frequency}:${start}` : null;
}

export function parseFrequency(
  value: string | null | undefined,
): ScoreFrequency {
  return SCORE_FREQUENCIES.find((f) => f === value) ?? DEFAULT_SCORE_FREQUENCY;
}
