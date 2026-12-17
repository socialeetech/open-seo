import { sort } from "remeda";

// Free AI numbers: where Google shows an AI Overview for tracked keywords, and
// the weekly figures typed in from ChatGPT's Business Hub.

const DAY_MS = 86_400_000;

export function hasAiOverview(serpFeatures: string | null): boolean {
  if (!serpFeatures) return false;
  try {
    const parsed: unknown = JSON.parse(serpFeatures);
    return (
      Array.isArray(parsed) &&
      parsed.some((item) => item === "ai_overview" || item === "ai_mode")
    );
  } catch {
    return false;
  }
}

export type AiPresence = {
  tracked: number;
  withOverview: number;
  keywords: string[];
};

/** Counts keywords once, even when both desktop and mobile were checked. */
export function summarizeAiPresence(
  rows: Array<{ keyword: string; serpFeatures: string | null }>,
): AiPresence {
  const seen = new Map<string, boolean>();
  for (const row of rows) {
    const key = row.keyword.trim().toLowerCase();
    seen.set(key, (seen.get(key) ?? false) || hasAiOverview(row.serpFeatures));
  }
  const keywords = [...seen].filter(([, shown]) => shown).map(([k]) => k);
  return {
    tracked: seen.size,
    withOverview: keywords.length,
    keywords: sort(keywords, (a, b) => a.localeCompare(b)).slice(0, 10),
  };
}

/** The Monday on or before `date`, as YYYY-MM-DD (UTC). */
export function weekStartOf(date: Date): string {
  const day = date.getUTCDay();
  const back = (day + 6) % 7;
  return new Date(date.getTime() - back * DAY_MS).toISOString().slice(0, 10);
}

export function isValidWeekStart(value: string): boolean {
  const time = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(time) && weekStartOf(new Date(time)) === value;
}
