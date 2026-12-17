// Google's own thresholds for Core Web Vitals, plus the Lighthouse score bands.

export type Rating = "good" | "needs_work" | "poor";

export function rateScore(score: number | null): Rating | null {
  if (score === null) return null;
  if (score >= 90) return "good";
  return score >= 50 ? "needs_work" : "poor";
}

export function rateLcp(ms: number | null): Rating | null {
  if (ms === null) return null;
  if (ms <= 2500) return "good";
  return ms <= 4000 ? "needs_work" : "poor";
}

export function rateInp(ms: number | null): Rating | null {
  if (ms === null) return null;
  if (ms <= 200) return "good";
  return ms <= 500 ? "needs_work" : "poor";
}

/** `milli` is the layout shift times 1000. */
export function rateCls(milli: number | null): Rating | null {
  if (milli === null) return null;
  if (milli <= 100) return "good";
  return milli <= 250 ? "needs_work" : "poor";
}

export type PageSpeedOpportunity = { title: string; savingsMs: number };

/**
 * The page's overall verdict. Real-user numbers win when Google has them,
 * because they are what the Page Experience signals use; otherwise the lab
 * score decides.
 */
export function overallRating(row: {
  score: number | null;
  fieldLcpMs: number | null;
  fieldInpMs: number | null;
  fieldClsMilli: number | null;
}): Rating | null {
  const field = [
    rateLcp(row.fieldLcpMs),
    rateInp(row.fieldInpMs),
    rateCls(row.fieldClsMilli),
  ].filter((r): r is Rating => r !== null);
  if (field.length > 0) {
    if (field.includes("poor")) return "poor";
    return field.includes("needs_work") ? "needs_work" : "good";
  }
  return rateScore(row.score);
}
