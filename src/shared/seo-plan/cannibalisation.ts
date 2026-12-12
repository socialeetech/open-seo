import { clamp, hasAnyTerm, logScale, pathOf } from "./ctr";
import type { Conflict, ConflictPage, PlanSettings, Row } from "./types";

// Two pages count as competing when both earn a real share of the views for
// the same search. This reads search data only, not the pages themselves, so
// the advice says to check the pages before merging anything.
const MIN_QUERY_IMPRESSIONS = 30;
const MIN_PAGE_IMPRESSIONS = 8;
const MIN_SHARE = 0.15;
const MAX_CONFLICTS = 40;
const ARCHIVE = /\/(page|tag|category|author)\/|[?&](p|page|paged)=/i;

type Split = { query: string; impressions: number; pages: ConflictPage[] };

function splitsByQuery(rows: Row[], settings: PlanSettings): Split[] {
  const byQuery = new Map<string, Row[]>();
  for (const row of rows) {
    if (ARCHIVE.test(row.page)) continue;
    const key = row.query.toLowerCase();
    if (hasAnyTerm(key, settings.ignoreTerms)) continue;
    const list = byQuery.get(key);
    if (list) list.push(row);
    else byQuery.set(key, [row]);
  }
  const out: Split[] = [];
  for (const [query, list] of byQuery) {
    const total = list.reduce((sum, r) => sum + r.impressions, 0);
    if (list.length < 2 || total < MIN_QUERY_IMPRESSIONS) continue;
    const pages = list
      .filter(
        (r) =>
          r.impressions >= MIN_PAGE_IMPRESSIONS &&
          r.impressions / total >= MIN_SHARE,
      )
      .map((r) => ({
        page: r.page,
        clicks: r.clicks,
        impressions: r.impressions,
        position: r.position,
        share: r.impressions / total,
      }));
    if (pages.length >= 2) out.push({ query, impressions: total, pages });
  }
  return out;
}

function adviceFor(pages: ConflictPage[]): string {
  const ranked = [...pages];
  ranked.sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions);
  const [main, ...others] = ranked;
  const mainPath = pathOf(main.page);
  const weak = others.filter(
    (p) => main.clicks > 0 && p.clicks <= main.clicks * 0.15,
  );
  if (weak.length === others.length) {
    return `Keep ${mainPath} as the page for these searches. Read ${others.map((p) => pathOf(p.page)).join(" and ")}: if they say the same thing, move anything useful into the main page and redirect them (301). If they serve a different need, retitle them so they stop overlapping.`;
  }
  return `Give each page one job. Keep ${mainPath} for the main search, then change the titles and headings of ${others.map((p) => pathOf(p.page)).join(" and ")} to aim at a different angle, and link each to ${mainPath} with a plain descriptive link.`;
}

export function findConflicts(input: {
  current: Row[];
  settings: PlanSettings;
}): Conflict[] {
  const groups = new Map<
    string,
    { pages: Map<string, ConflictPage>; queries: Split[] }
  >();
  for (const split of splitsByQuery(input.current, input.settings)) {
    const keys = split.pages.map((p) => p.page);
    keys.sort();
    const key = keys.join("|");
    let group = groups.get(key);
    if (!group) {
      group = { pages: new Map(), queries: [] };
      groups.set(key, group);
    }
    group.queries.push(split);
    for (const p of split.pages) {
      const seen = group.pages.get(p.page);
      group.pages.set(p.page, {
        page: p.page,
        clicks: (seen?.clicks ?? 0) + p.clicks,
        impressions: (seen?.impressions ?? 0) + p.impressions,
        position:
          ((seen?.position ?? 0) * (seen?.impressions ?? 0) +
            p.position * p.impressions) /
          ((seen?.impressions ?? 0) + p.impressions),
        share: 0,
      });
    }
  }
  const out: Conflict[] = [];
  const ceiling = Math.max(
    1,
    ...[...groups.values()].map((g) =>
      g.queries.reduce((sum, q) => sum + q.impressions, 0),
    ),
  );
  for (const [key, group] of groups) {
    const impressions = group.queries.reduce((s, q) => s + q.impressions, 0);
    const pages = [...group.pages.values()];
    for (const p of pages) p.share = p.impressions / Math.max(1, impressions);
    pages.sort((a, b) => b.impressions - a.impressions);
    const queries = group.queries.map((q) => ({
      query: q.query,
      impressions: q.impressions,
    }));
    queries.sort((a, b) => b.impressions - a.impressions);
    out.push({
      id: `conflict:${key}`,
      pages,
      queries: queries.slice(0, 5),
      queryCount: queries.length,
      impressions,
      priority: Math.round(
        clamp(
          30 + 0.5 * logScale(impressions, ceiling) + 4 * queries.length,
          0,
          100,
        ),
      ),
      advice: adviceFor(pages),
    });
  }
  out.sort((a, b) => b.priority - a.priority);
  return out.slice(0, MAX_CONFLICTS);
}
