import type { Row } from "@/shared/seo-plan/types";
import type { TaskDraft } from "@/shared/seo-tasks/types";
import { draftOf, type LocalScope } from "./taskKit";

// The organic side of local search: web results for searches with a place in
// them ("ivf clinic in navrangpura") or "near me" in them. These come from
// Search Console, so they're only as good as that connection.

const NEAR_ME =
  /\b(near me|nearby|near by|around me|close to me|closest|nearest|open now)\b/i;
const MIN_IMPRESSIONS = 10;
const PUSH_FROM = 4;
const PUSH_TO = 20;
const MAX_EVIDENCE = 8;
const MAX_PLACE_TASKS = 4;

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

export type LocalQuery = {
  query: string;
  clicks: number;
  impressions: number;
  /** Average position, weighted by impressions. */
  position: number;
  pages: string[];
  nearMe: boolean;
  /** The place names from the settings that the search contains. */
  places: string[];
};

export type LocalOrganic = {
  queries: LocalQuery[];
  clicks: number;
  impressions: number;
  /** Local searches as a share of the site's clicks, 0 to 1. */
  clickShare: number;
  /** Each place we serve, with what search shows for it. */
  byPlace: Array<{
    place: string;
    clicks: number;
    impressions: number;
    queries: number;
    bestPosition: number | null;
  }>;
};

function wholeWord(haystack: string, needle: string): boolean {
  const n = norm(needle);
  if (!n) return false;
  return new RegExp(
    `(^|[^\\p{L}\\p{N}])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}\\p{N}])`,
    "u",
  ).test(haystack);
}

export function findLocalQueries(rows: Row[], places: string[]): LocalOrganic {
  const known = [...new Set(places.map((p) => p.trim()).filter(Boolean))];
  const merged = new Map<
    string,
    {
      clicks: number;
      impressions: number;
      weighted: number;
      pages: Set<string>;
    }
  >();
  let siteClicks = 0;
  for (const r of rows) {
    siteClicks += r.clicks;
    const q = norm(r.query);
    const m = merged.get(q) ?? {
      clicks: 0,
      impressions: 0,
      weighted: 0,
      pages: new Set<string>(),
    };
    m.clicks += r.clicks;
    m.impressions += r.impressions;
    m.weighted += r.position * r.impressions;
    m.pages.add(r.page);
    merged.set(q, m);
  }
  const queries: LocalQuery[] = [];
  for (const [query, m] of merged) {
    const nearMe = NEAR_ME.test(query);
    const matched = known.filter((p) => wholeWord(query, p));
    if (!nearMe && matched.length === 0) continue;
    queries.push({
      query,
      clicks: m.clicks,
      impressions: m.impressions,
      position: m.impressions > 0 ? m.weighted / m.impressions : 0,
      pages: [...m.pages],
      nearMe,
      places: matched,
    });
  }
  queries.sort((a, b) => b.impressions - a.impressions);
  const clicks = queries.reduce((s, q) => s + q.clicks, 0);
  const byPlace = known.map((place) => {
    const mine = queries.filter((q) => q.places.includes(place));
    return {
      place,
      clicks: mine.reduce((s, q) => s + q.clicks, 0),
      impressions: mine.reduce((s, q) => s + q.impressions, 0),
      queries: mine.length,
      bestPosition: mine.length
        ? Math.min(...mine.map((q) => q.position))
        : null,
    };
  });
  return {
    queries,
    clicks,
    impressions: queries.reduce((s, q) => s + q.impressions, 0),
    clickShare: siteClicks > 0 ? clicks / siteClicks : 0,
    byPlace,
  };
}

export function organicTasks(
  scope: LocalScope,
  organic: LocalOrganic,
  places: string[],
): TaskDraft[] {
  const out: TaskDraft[] = [];
  const stuck = organic.queries.filter(
    (q) =>
      q.impressions >= MIN_IMPRESSIONS &&
      q.position >= PUSH_FROM &&
      q.position <= PUSH_TO,
  );
  if (stuck.length > 0) {
    out.push(
      draftOf(scope, {
        id: "organic:push",
        type: "local-organic",
        source: "organic",
        title: `Lift ${stuck.length} local searches stuck below the top 3`,
        detail:
          "Searches with a place or 'near me' in them where the site shows, but not high enough to get clicks.",
        priority: 60,
        steps: [
          "For each search, check the page that ranks answers it directly: the service, the place, the price, how to book.",
          "Put the place name in the title, the first heading and the opening paragraph of the page, once and naturally.",
          "Add the business's address, phone and a map to that page, and link to it from the home page and the Business Profile.",
          "Link to it from related pages with the search words as the link text.",
        ],
        evidence: stuck
          .slice(0, MAX_EVIDENCE)
          .map(
            (q) =>
              `"${q.query}": position ${q.position.toFixed(1)}, ${q.impressions} impressions, ${q.clicks} clicks`,
          ),
        expect: "These searches move up and start collecting clicks.",
      }),
    );
  }
  const quiet = organic.byPlace
    .filter((p) => p.impressions === 0)
    .slice(0, MAX_PLACE_TASKS);
  for (const p of quiet) {
    out.push(
      draftOf(scope, {
        id: `organic:place:${norm(p.place)}`,
        type: "local-organic",
        source: "organic",
        title: `Nothing in search for "${p.place}"`,
        detail: `No searches containing "${p.place}" brought the site up in this window. If the business serves it, searchers there can't find it.`,
        priority: 44,
        steps: [
          `Make a page about serving ${p.place}: what's offered there, how to reach you from there, real local detail. No copy of another area's page with the name swapped.`,
          "Link to it from the home page or the service pages, and add the place to the Business Profile's service area.",
        ],
        evidence: [
          `0 impressions for "${p.place}" in the Search Console window.`,
        ],
        expect: `Searches with "${p.place}" start to show impressions.`,
      }),
    );
  }
  if (places.length === 0 && organic.queries.length === 0) return out;
  return out;
}
