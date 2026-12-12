// Searches people put to AI assistants (ChatGPT, Gemini, Perplexity, Google's
// AI answers) when they're looking for a local business. They're longer and
// more like questions than keyword searches, so they're written out here as
// questions. Use them to check by hand, or feed them to the AI visibility
// tracker.

export type PromptKind = "discover" | "service" | "compare" | "trust" | "price";

export type LocalPrompt = { prompt: string; kind: PromptKind };

const MAX_PROMPTS = 30;
const MAX_PLACES = 4;
const MAX_SERVICES = 4;
const MAX_RIVALS = 2;

export const PROMPT_KIND_LABEL: Record<PromptKind, string> = {
  discover: "Finding a business",
  service: "Looking for a service",
  compare: "Comparing",
  trust: "Checking the name",
  price: "Cost",
};

export function localPrompts(input: {
  brand: string;
  category: string | null;
  services: string[];
  places: string[];
  rivals: string[];
}): LocalPrompt[] {
  const { brand } = input;
  const category = input.category?.trim() || null;
  const places = input.places.filter(Boolean).slice(0, MAX_PLACES);
  const services = input.services.filter(Boolean).slice(0, MAX_SERVICES);
  const rivals = input.rivals.filter(Boolean).slice(0, MAX_RIVALS);
  const out: LocalPrompt[] = [];
  const add = (kind: PromptKind, prompt: string) => out.push({ kind, prompt });

  for (const place of places) {
    if (category) {
      add("discover", `What are the best ${category} in ${place}?`);
      add(
        "discover",
        `Which ${category} in ${place} would you recommend, and why?`,
      );
    }
    for (const service of services) {
      add("service", `Where can I get ${service} in ${place}?`);
      add("price", `How much does ${service} cost in ${place}?`);
    }
  }
  if (category) {
    add("discover", `Best ${category} near me`);
    add("discover", `Which ${category} has the best reviews around here?`);
  }
  add("trust", `Is ${brand} good? What do people say about it?`);
  for (const place of places.slice(0, 2))
    add("trust", `Is ${brand} in ${place} worth going to?`);
  for (const rival of rivals) {
    add(
      "compare",
      `${brand} or ${rival}: which is better${places[0] ? ` in ${places[0]}` : ""}?`,
    );
  }
  const seen = new Set<string>();
  return out
    .filter((p) => {
      const key = p.prompt.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, MAX_PROMPTS);
}
