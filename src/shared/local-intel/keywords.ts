// Ideas for local keywords to put on the map tracker. Each keyword is checked
// at every point of the grid, so every extra one adds a full grid of lookups
// to each check. That's why these are suggestions, not something added for you.

export type KeywordIdea = {
  keyword: string;
  /** Why it's worth tracking. */
  reason: string;
};

const MAX_IDEAS = 30;
const MAX_PLACES = 4;
const MAX_SERVICES = 5;

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

export function keywordIdeas(input: {
  category: string | null;
  services: string[];
  places: string[];
  existing: string[];
}): KeywordIdea[] {
  const category = input.category ? norm(input.category) : null;
  const services = input.services
    .map(norm)
    .filter(Boolean)
    .slice(0, MAX_SERVICES);
  const places = input.places.map(norm).filter(Boolean).slice(0, MAX_PLACES);
  const have = new Set(input.existing.map(norm));
  const out: KeywordIdea[] = [];
  const add = (keyword: string, reason: string) => {
    const k = norm(keyword);
    if (!k || have.has(k)) return;
    have.add(k);
    out.push({ keyword: k, reason });
  };
  if (category) {
    add(
      `${category} near me`,
      "The search people make from their phone. Map results change with where they stand.",
    );
    add(category, "The plain category search, as it shows near the business.");
    add(`best ${category}`, "People comparing before they choose.");
    add(`${category} open now`, "Urgent searches, often from a phone.");
  }
  for (const service of services) {
    add(`${service} near me`, "A specific service, searched nearby.");
    if (category)
      add(`${service} ${category}`, "Service and kind of business together.");
  }
  for (const place of places) {
    if (category)
      add(`${category} in ${place}`, `How people in ${place} search.`);
    for (const service of services.slice(0, 2))
      add(`${service} in ${place}`, `A service in ${place}.`);
  }
  return out.slice(0, MAX_IDEAS);
}

/** Best guess at the area and city from an address, for the settings form. */
export function placesFromAddress(address: string | null): string[] {
  if (!address) return [];
  const parts = address
    .split(",")
    .map((p) => p.trim())
    .filter((p) => p && !/^\d{5,6}$/.test(p) && !/^india$/i.test(p));
  // "Area, City, State 380009": the city is the second to last part.
  const clean = parts.map((p) => p.replace(/\s+\d{5,6}$/, "").trim());
  if (clean.length >= 3)
    return [
      clean[clean.length - 2] ?? "",
      clean[clean.length - 3] ?? "",
    ].filter(Boolean);
  return clean.slice(0, 2);
}

const FILLER = /\b(near me|nearby|open now|best|top|in|at|around)\b/g;

/**
 * The services in a list of tracked keywords: what's left once places and
 * filler words are taken out. "teeth whitening in navrangpura" -> "teeth whitening".
 */
export function servicesFromKeywords(input: {
  keywords: string[];
  places: string[];
  category: string | null;
}): string[] {
  const places = input.places.map(norm).filter(Boolean);
  const category = input.category ? norm(input.category) : null;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const keyword of input.keywords) {
    let text = norm(keyword);
    for (const place of places) text = text.split(place).join(" ");
    text = norm(text.replace(FILLER, " "));
    if (!text || text === category || seen.has(text)) continue;
    seen.add(text);
    out.push(text);
  }
  return out;
}
