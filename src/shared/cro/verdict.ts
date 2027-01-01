import { sort } from "remeda";
import { shortfall, sumBy } from "./stats";
import type { Cell } from "./types";

// Is a page converting badly because of the page, or because of who is sent to
// it? Every source converts at its own pace across the site, so a page's own
// mix of visitors says what it should bring. What is missing then either shows
// for every source (the page) or for one (the promise and the page don't fit).

/** One source explains the gap when it holds this much of it... */
const ONE_SOURCE_SHARE = 0.7;
/** ...and the page does at least this well for everyone else. */
const OTHERS_FINE_SHARE = 0.85;
const MIN_OTHERS_EXPECTED = 2;

export type PageVerdict = {
  page: string;
  verdict: "page" | "match" | "fine" | "too_little_data";
  sessions: number;
  conversions: number;
  expected: number;
  lost: number | null;
  /** The source behind a "match" verdict. */
  source: { name: string; sessions: number; conversions: number } | null;
};

function bySource(cells: Cell[]) {
  const totals = new Map<string, { sessions: number; conversions: number }>();
  for (const c of cells) {
    const t = totals.get(c.source) ?? { sessions: 0, conversions: 0 };
    t.sessions += c.sessions;
    t.conversions += c.conversions;
    totals.set(c.source, t);
  }
  return totals;
}

export function judgePages(cells: Cell[]): PageVerdict[] {
  const site = bySource(cells);
  const pages = new Map<string, Cell[]>();
  for (const c of cells) pages.set(c.page, [...(pages.get(c.page) ?? []), c]);

  const verdicts = [...pages].map(([page, rows]): PageVerdict => {
    const sources = rows.map((r) => {
      const all = site.get(r.source);
      const usual =
        all && all.sessions > 0 ? all.conversions / all.sessions : 0;
      return { ...r, expected: r.sessions * usual };
    });
    const conversions = sumBy(rows, (r) => r.conversions);
    const expected = sumBy(sources, (s) => s.expected);
    const base = {
      page,
      sessions: sumBy(rows, (r) => r.sessions),
      conversions,
      expected,
    };
    const lost = shortfall(conversions, expected);
    if (lost === null)
      return {
        ...base,
        // Enough expected to have noticed a gap, and there wasn't one.
        verdict: expected >= 5 ? "fine" : "too_little_data",
        lost: null,
        source: null,
      };
    const [worst] = sort(
      sources,
      (a, b) => b.expected - b.conversions - (a.expected - a.conversions),
    );
    const othersExpected = expected - (worst?.expected ?? 0);
    const othersGot = conversions - (worst?.conversions ?? 0);
    const oneSource =
      worst !== undefined &&
      worst.expected - worst.conversions >= lost * ONE_SOURCE_SHARE &&
      othersExpected >= MIN_OTHERS_EXPECTED &&
      othersGot >= othersExpected * OTHERS_FINE_SHARE;
    return {
      ...base,
      verdict: oneSource ? "match" : "page",
      lost,
      source: oneSource
        ? {
            name: worst.source,
            sessions: worst.sessions,
            conversions: worst.conversions,
          }
        : null,
    };
  });
  return sort(
    verdicts,
    (a, b) => (b.lost ?? 0) - (a.lost ?? 0) || b.sessions - a.sessions,
  );
}

export type SourceVerdict = {
  source: string;
  sessions: number;
  conversions: number;
  /** Conversions missing against the rest of the site, or null when it holds. */
  lost: number | null;
};

/** Sources whose visitors convert far worse than everyone else, everywhere. */
export function judgeSources(cells: Cell[]): SourceVerdict[] {
  const totals = bySource(cells);
  const sessions = sumBy(cells, (c) => c.sessions);
  const conversions = sumBy(cells, (c) => c.conversions);
  return sort(
    [...totals].map(([source, t]) => {
      const others = sessions - t.sessions;
      const usual = others > 0 ? (conversions - t.conversions) / others : 0;
      // Half the usual rate is normal for colder traffic, so only a wider gap
      // counts.
      return {
        source,
        ...t,
        lost: shortfall(t.conversions, t.sessions * usual * 0.5),
      };
    }),
    (a, b) => b.sessions - a.sessions,
  );
}
