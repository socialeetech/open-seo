import type {
  IntelBusiness,
  IntelData,
  IntelEarlier,
  IntelLatest,
  IntelPoint,
  IntelScan,
  IntelTracker,
} from "./types";

// Joins the rows the database returns into the compact shape the screens use.
// It lives here, away from the queries, so the join can be tested on its own.

export type ScanRow = {
  id: string;
  checkId: string;
  keyword: string;
  at: string;
};
export type PointRow = {
  scanId: string;
  id: string;
  row: number;
  col: number;
  status: string;
  rank: number | null;
};
export type BusinessRow = {
  id: string;
  scanId: string;
  identity: string;
  title: string;
  cid: string | null;
  placeId: string | null;
  address: string | null;
  rating: number | null;
  reviews: number | null;
};
export type CellRow = {
  scanId: string;
  pointId: string;
  businessId: string;
  rank: number;
};

export type AssembleInput = {
  tracker: IntelTracker;
  scans: ScanRow[];
  points: PointRow[];
  /** Scans whose full listings are wanted: the newest per keyword. */
  latestIds: string[];
  /** Scans wanted only for how many reviews each business had then. */
  earlierIds: string[];
  businesses: BusinessRow[];
  cells: CellRow[];
};

function group<T>(rows: T[], by: (row: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const key = by(row);
    const list = map.get(key);
    if (list) list.push(row);
    else map.set(key, [row]);
  }
  return map;
}

const toBusiness = (b: BusinessRow): IntelBusiness => ({
  key: b.identity,
  title: b.title,
  cid: b.cid,
  placeId: b.placeId,
  address: b.address,
  rating: b.rating,
  reviews: b.reviews,
});

export function assembleIntel(input: AssembleInput): IntelData {
  const pointsByScan = group(input.points, (p) => p.scanId);
  const businessesByScan = group(input.businesses, (b) => b.scanId);
  const cellsByScan = group(input.cells, (c) => c.scanId);

  const scans: IntelScan[] = input.scans.map((s) => ({
    id: s.id,
    checkId: s.checkId,
    keyword: s.keyword,
    at: s.at,
    points: (pointsByScan.get(s.id) ?? []).map(
      (p): IntelPoint => ({
        id: p.id,
        row: p.row,
        col: p.col,
        rank: p.rank,
        status: p.status,
      }),
    ),
  }));

  const latest: IntelLatest[] = input.latestIds.map((scanId) => {
    const rows = businessesByScan.get(scanId) ?? [];
    const indexOf = new Map(rows.map((b, i) => [b.id, i]));
    const cells: IntelLatest["cells"] = [];
    for (const cell of cellsByScan.get(scanId) ?? []) {
      const index = indexOf.get(cell.businessId);
      if (index !== undefined) cells.push([cell.pointId, index, cell.rank]);
    }
    return { scanId, businesses: rows.map(toBusiness), cells };
  });

  const byId = new Map(input.scans.map((s) => [s.id, s]));
  const earlier: IntelEarlier[] = input.earlierIds.flatMap((scanId) => {
    const scan = byId.get(scanId);
    if (!scan) return [];
    return [
      {
        scanId,
        keyword: scan.keyword,
        at: scan.at,
        businesses: (businessesByScan.get(scanId) ?? []).map(toBusiness),
      },
    ];
  });

  return { tracker: input.tracker, scans, latest, earlier };
}

/**
 * Which scans to load. Per keyword: the newest few for the trend, and the
 * oldest one for how fast reviews have grown. `scans` must be newest first.
 */
export function pickScans(
  scans: Array<{ id: string; keyword: string }>,
  perKeyword: number,
): { keep: string[]; latest: string[]; earlier: string[] } {
  const byKeyword = group(scans, (s) => s.keyword);
  const keep: string[] = [];
  const latest: string[] = [];
  const earlier: string[] = [];
  for (const list of byKeyword.values()) {
    const newest = list.slice(0, perKeyword);
    keep.push(...newest.map((s) => s.id));
    const first = newest[0];
    if (first) latest.push(first.id);
    const oldest = list.at(-1);
    if (oldest && oldest.id !== first?.id) earlier.push(oldest.id);
  }
  return { keep, latest, earlier };
}
