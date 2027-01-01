// Small numbers bounce around. Everything that calls something a problem goes
// through here, so three lucky sales never turn into a "finding".

const MIN_EXPECTED = 5;

export const rate = (part: number, whole: number): number | null =>
  whole > 0 ? part / whole : null;

/**
 * How many conversions are missing, or null when the gap could be chance: at
 * least five expected, and a gap of two standard deviations.
 */
export function shortfall(got: number, expected: number): number | null {
  const lost = expected - got;
  return expected >= MIN_EXPECTED && lost >= 2 * Math.sqrt(expected)
    ? lost
    : null;
}

export const pct = (value: number | null): string => {
  if (value === null) return "-";
  const n = value * 100;
  return `${n >= 10 ? Math.round(n) : Math.round(n * 10) / 10}%`;
};

export const int = (n: number) => Math.round(n).toLocaleString("en-US");

export const conversionsText = (n: number) =>
  `${int(n)} ${Math.round(n) === 1 ? "conversion" : "conversions"}`;

export function sumBy<T>(rows: T[], value: (row: T) => number): number {
  return rows.reduce((total, row) => total + value(row), 0);
}
