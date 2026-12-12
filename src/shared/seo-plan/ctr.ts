// A typical click curve by ranking spot. Real click rates swing a lot with the
// search type, the features on the page and the brand, so anything built on
// this is a rough guide for ordering work, never a forecast.
const CURVE = [0.28, 0.15, 0.1, 0.07, 0.055, 0.04, 0.032, 0.026, 0.021, 0.018];

export function expectedCtr(position: number): number {
  if (!Number.isFinite(position) || position < 1) return CURVE[0];
  const spot = Math.round(position);
  if (spot <= CURVE.length) return CURVE[spot - 1];
  // Page two and beyond: a slow slide from 1.2% down to 0.3%.
  const slide = Math.min(1, (spot - 11) / 20);
  return 0.012 - slide * 0.009;
}

export function wordsOf(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

export function hasAnyTerm(text: string, terms: string[]): boolean {
  if (terms.length === 0) return false;
  const lower = text.toLowerCase();
  return terms.some((term) => term.length > 0 && lower.includes(term));
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** 0 to 100, on a log scale so one huge number doesn't flatten the rest. */
export function logScale(value: number, ceiling: number): number {
  if (value <= 0 || ceiling <= 0) return 0;
  return clamp((100 * Math.log10(1 + value)) / Math.log10(1 + ceiling), 0, 100);
}

export function pathOf(page: string): string {
  try {
    const url = new URL(page);
    return `${url.pathname}${url.search}` || "/";
  } catch {
    return page;
  }
}
