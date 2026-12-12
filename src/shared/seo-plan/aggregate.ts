import type { Row } from "./types";

export type QueryTotals = {
  query: string;
  clicks: number;
  impressions: number;
  /** Average spot, weighted by impressions. */
  position: number;
  /** The page that earns the most from this query. */
  topPage: string;
  pageCount: number;
};

export function totalsByQuery(rows: Row[]): Map<string, QueryTotals> {
  const work = new Map<
    string,
    {
      clicks: number;
      impressions: number;
      weighted: number;
      best: { page: string; clicks: number; impressions: number };
      pages: Set<string>;
    }
  >();
  for (const row of rows) {
    const key = row.query.toLowerCase();
    let entry = work.get(key);
    if (!entry) {
      entry = {
        clicks: 0,
        impressions: 0,
        weighted: 0,
        best: { page: row.page, clicks: -1, impressions: -1 },
        pages: new Set(),
      };
      work.set(key, entry);
    }
    entry.clicks += row.clicks;
    entry.impressions += row.impressions;
    entry.weighted += row.position * row.impressions;
    entry.pages.add(row.page);
    const better =
      row.clicks > entry.best.clicks ||
      (row.clicks === entry.best.clicks &&
        row.impressions > entry.best.impressions);
    if (better) {
      entry.best = {
        page: row.page,
        clicks: row.clicks,
        impressions: row.impressions,
      };
    }
  }
  const out = new Map<string, QueryTotals>();
  for (const [query, e] of work) {
    out.set(query, {
      query,
      clicks: e.clicks,
      impressions: e.impressions,
      position: e.impressions > 0 ? e.weighted / e.impressions : 0,
      topPage: e.best.page,
      pageCount: e.pages.size,
    });
  }
  return out;
}

export type PageTotals = {
  page: string;
  clicks: number;
  impressions: number;
  position: number;
};

export function totalsByPage(rows: Row[]): Map<string, PageTotals> {
  const work = new Map<
    string,
    { clicks: number; impressions: number; weighted: number }
  >();
  for (const row of rows) {
    const entry = work.get(row.page) ?? {
      clicks: 0,
      impressions: 0,
      weighted: 0,
    };
    entry.clicks += row.clicks;
    entry.impressions += row.impressions;
    entry.weighted += row.position * row.impressions;
    work.set(row.page, entry);
  }
  const out = new Map<string, PageTotals>();
  for (const [page, e] of work) {
    out.set(page, {
      page,
      clicks: e.clicks,
      impressions: e.impressions,
      position: e.impressions > 0 ? e.weighted / e.impressions : 0,
    });
  }
  return out;
}

export function toRows(
  tuples: Array<[string, string, number, number, number]>,
): Row[] {
  return tuples.map(([query, page, clicks, impressions, position]) => ({
    query,
    page,
    clicks,
    impressions,
    position,
  }));
}
