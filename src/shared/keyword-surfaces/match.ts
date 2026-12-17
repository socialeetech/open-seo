const clean = (value: string) =>
  value.trim().toLowerCase().replace(/\s+/g, " ");

/** True when the search term is the keyword, or contains it, or is inside it. */
export function termMatches(keyword: string, term: string): boolean {
  const a = clean(keyword);
  const b = clean(term);
  if (!a || !b) return false;
  return a === b || b.includes(a) || a.includes(b);
}

export const sameKeyword = (a: string, b: string) => clean(a) === clean(b);
