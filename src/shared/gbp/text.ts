// Small text helpers the profile review and the scorecard both use.

const FILLER = new Set([
  "the",
  "and",
  "for",
  "near",
  "best",
  "top",
  "in",
  "of",
]);

/** Lower-case words of three or more letters, without filler. */
export function words(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 2 && !FILLER.has(w));
}

/** The locality from "street, city, state postcode", or undefined. */
export function cityOf(address: string | null): string | undefined {
  return /,\s*([^,]+),\s*[^,]*$/.exec(address ?? "")?.[1]?.trim();
}

/** A keyword's words without the place and the "near me" words. */
export function keywordCore(keyword: string, address: string | null): string[] {
  const place = new Set(words(address ?? ""));
  return words(keyword).filter((w) => !place.has(w) && w !== "near");
}

export function daysSince(iso: string | null | undefined, now: Date) {
  if (!iso) return null;
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return null;
  return Math.max(0, Math.round((now.getTime() - time) / 86_400_000));
}

/** Only the digits, last ten, so "+91 99999 99999" and "099999-99999" match. */
export function phoneKey(phone: string | null | undefined): string | null {
  const digits = (phone ?? "").replace(/\D/g, "");
  return digits.length >= 8 ? digits.slice(-10) : null;
}

/** The latest of some ISO times, or undefined when there are none. */
export function newestOf(times: string[]): string | undefined {
  return times.reduce<string | undefined>(
    (best, t) => (best === undefined || t > best ? t : best),
    undefined,
  );
}
