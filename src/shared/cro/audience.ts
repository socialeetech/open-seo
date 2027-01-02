import { sort } from "remeda";
import { sourceName, TEAM } from "./sources";
import { sumBy } from "./stats";

// Leaves out visits no person made. Analytics' own filter misses the bot waves
// that open thousands of product pages from a few countries, and one of those
// makes every rate on the site meaningless.

export type VisitRow = {
  country: string;
  sourceMedium: string;
  sessions: number;
  engaged: number;
};

/** "people" leaves out bots and staff, "all" keeps everything; anything else
 *  is the one country to look at. */
export type AudienceChoice = "people" | "all" | (string & {});

const MIN_VISITS = 100;
/** Almost nobody real leaves this often without doing a thing. */
const BOT_ENGAGED = 0.1;
/** Once bots are this much of the traffic, other odd countries are suspects. */
const WAVE_SHARE = 0.2;
/** Against the home country: below this a country doesn't act like buyers. */
const LIKE_HOME = 0.6;
/** Too few visits to judge a country alone; these are judged together. */
const SMALL = 30;

export type Country = {
  name: string;
  sessions: number;
  engaged: number;
  kept: boolean;
};

export type Audience = {
  choice: AudienceChoice;
  /** The countries to ask Analytics for, or null for all of them. */
  keep: string[] | null;
  countries: Country[];
  /** Where most real visitors are. */
  home: string | null;
  recorded: number;
  kept: number;
  team: number;
  /** The utm values behind each source that is left, biggest first. */
  sources: Array<{ name: string; sessions: number; values: string[] }>;
  /** The utm values of visits by staff. */
  teamValues: string[];
};

const engagedRate = (c: { sessions: number; engaged: number }) =>
  c.sessions > 0 ? c.engaged / c.sessions : 0;

function keepers(countries: Array<Omit<Country, "kept">>, recorded: number) {
  const isBot = (c: Omit<Country, "kept">) =>
    c.sessions >= MIN_VISITS && engagedRate(c) < BOT_ENGAGED;
  const people = countries.filter((c) => !isBot(c));
  const [home] = sort(people, (a, b) => b.engaged - a.engaged);
  const bots = recorded - sumBy(people, (c) => c.sessions);
  if (!home || bots < recorded * WAVE_SHARE) return { home, kept: people };
  // In a wave the same bots also come from dozens of countries in small
  // numbers, and press a little more. Real visitors act like the home ones.
  const bar = engagedRate(home) * LIKE_HOME;
  const small = people.filter((c) => c !== home && c.sessions < SMALL);
  const smallPass =
    engagedRate({
      sessions: sumBy(small, (c) => c.sessions),
      engaged: sumBy(small, (c) => c.engaged),
    }) >= bar;
  return {
    home,
    kept: people.filter(
      (c) =>
        c === home || (c.sessions < SMALL ? smallPass : engagedRate(c) >= bar),
    ),
  };
}

export function pickAudience(
  rows: VisitRow[],
  choice: AudienceChoice,
): Audience {
  const byCountry = new Map<string, { sessions: number; engaged: number }>();
  for (const r of rows) {
    const c = byCountry.get(r.country) ?? { sessions: 0, engaged: 0 };
    c.sessions += r.sessions;
    c.engaged += r.engaged;
    byCountry.set(r.country, c);
  }
  const all = [...byCountry].map(([name, c]) => ({ name, ...c }));
  const recorded = sumBy(rows, (r) => r.sessions);
  const { home, kept } = keepers(all, recorded);
  const names = new Set(
    choice === "all"
      ? all.map((c) => c.name)
      : choice === "people"
        ? kept.map((c) => c.name)
        : [choice],
  );
  const inside = rows.filter((r) => names.has(r.country));
  const isTeam = (r: VisitRow) => sourceName(r.sourceMedium) === TEAM;
  const people = choice === "all" ? inside : inside.filter((r) => !isTeam(r));

  const sources = new Map<string, { sessions: number; values: Set<string> }>();
  for (const r of people) {
    const name = sourceName(r.sourceMedium);
    const s = sources.get(name) ?? { sessions: 0, values: new Set() };
    s.sessions += r.sessions;
    s.values.add(r.sourceMedium);
    sources.set(name, s);
  }
  return {
    choice,
    keep: names.size === all.length ? null : [...names],
    countries: sort(
      all.map((c) => ({ ...c, kept: names.has(c.name) })),
      (a, b) => b.sessions - a.sessions,
    ),
    home: home?.name ?? null,
    recorded,
    kept: sumBy(people, (r) => r.sessions),
    team: sumBy(inside.filter(isTeam), (r) => r.sessions),
    sources: sort(
      [...sources].map(([name, s]) => ({
        name,
        sessions: s.sessions,
        values: [...s.values],
      })),
      (a, b) => b.sessions - a.sessions,
    ),
    teamValues: [...new Set(rows.filter(isTeam).map((r) => r.sourceMedium))],
  };
}
