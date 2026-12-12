import type { IntelPoint, IntelScan } from "./types";

// How visible a business is across a map grid. The score is ours, not
// Google's: each point earns more the nearer the top it ranks, then the points
// are averaged. It exists so a location has one number to watch over time. The
// pieces under it (coverage, top-3 share, average rank) are the figures local
// SEO tools usually quote, defined here so they mean one thing.

const NOT_RANKED = 21;
const TOP3 = 3;

/** Worth of one grid point, by where the business ranked there. */
export function pointScore(rank: number | null): number {
  if (rank === null || rank > 20) return 0;
  if (rank === 1) return 1;
  if (rank === 2) return 0.85;
  if (rank === 3) return 0.7;
  if (rank <= 5) return 0.5;
  if (rank <= 10) return 0.3;
  return 0.12;
}

export type Sector = "N" | "NE" | "E" | "SE" | "S" | "SW" | "W" | "NW";
export const SECTORS: Sector[] = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

/** Which way a grid point lies from the centre. Row 0 is north. */
export function sectorOf(
  point: Pick<IntelPoint, "row" | "col">,
  gridSize: number,
): Sector | null {
  const middle = (gridSize - 1) / 2;
  const dx = point.col - middle;
  const dy = middle - point.row;
  if (dx === 0 && dy === 0) return null;
  const degrees = (Math.atan2(dx, dy) * 180) / Math.PI;
  const bin = Math.round(((degrees + 360) % 360) / 45) % 8;
  return SECTORS[bin] ?? null;
}

export type ScanMetrics = {
  done: number;
  found: number;
  top3: number;
  /** Share of points where it ranked at all, 0 to 1. */
  coverage: number;
  /** Share of points where it ranked in the top 3, 0 to 1. */
  top3Share: number;
  /** Average rank where it showed up. */
  avgRank: number | null;
  /** Average rank counting a miss as 21, so a miss always costs. */
  avgRankAll: number;
  /** 0 to 100. */
  score: number;
  centerRank: number | null;
  rings: Array<{
    ring: number;
    done: number;
    found: number;
    top3: number;
    score: number;
  }>;
  sectors: Array<{ sector: Sector; done: number; score: number }>;
};

export function scanMetrics(
  points: IntelPoint[],
  gridSize: number,
): ScanMetrics | null {
  const done = points.filter((p) => p.status === "completed");
  if (done.length === 0) return null;
  const middle = (gridSize - 1) / 2;
  const found = done.filter((p) => p.rank !== null);
  const top3 = found.filter((p) => (p.rank ?? NOT_RANKED) <= TOP3);
  const rankSum = found.reduce((sum, p) => sum + (p.rank ?? 0), 0);
  const allSum = done.reduce((sum, p) => sum + (p.rank ?? NOT_RANKED), 0);
  const scoreSum = done.reduce((sum, p) => sum + pointScore(p.rank), 0);

  const ringMap = new Map<
    number,
    { done: number; found: number; top3: number; sum: number }
  >();
  const sectorMap = new Map<Sector, { done: number; sum: number }>();
  for (const p of done) {
    const ring = Math.ceil(
      Math.max(Math.abs(p.row - middle), Math.abs(p.col - middle)),
    );
    const r = ringMap.get(ring) ?? { done: 0, found: 0, top3: 0, sum: 0 };
    r.done += 1;
    r.sum += pointScore(p.rank);
    if (p.rank !== null) r.found += 1;
    if (p.rank !== null && p.rank <= TOP3) r.top3 += 1;
    ringMap.set(ring, r);
    const sector = sectorOf(p, gridSize);
    if (sector) {
      const s = sectorMap.get(sector) ?? { done: 0, sum: 0 };
      s.done += 1;
      s.sum += pointScore(p.rank);
      sectorMap.set(sector, s);
    }
  }
  const rings = [...ringMap].map(([ring, v]) => ({
    ring,
    done: v.done,
    found: v.found,
    top3: v.top3,
    score: Math.round((v.sum / v.done) * 100),
  }));
  rings.sort((a, b) => a.ring - b.ring);
  const sectors = SECTORS.flatMap((sector) => {
    const s = sectorMap.get(sector);
    return s
      ? [{ sector, done: s.done, score: Math.round((s.sum / s.done) * 100) }]
      : [];
  });
  const center = points.find(
    (p) => p.row === Math.round(middle) && p.col === Math.round(middle),
  );
  return {
    done: done.length,
    found: found.length,
    top3: top3.length,
    coverage: found.length / done.length,
    top3Share: top3.length / done.length,
    avgRank: found.length ? rankSum / found.length : null,
    avgRankAll: allSum / done.length,
    score: Math.round((scoreSum / done.length) * 100),
    centerRank: center?.rank ?? null,
    rings,
    sectors,
  };
}

export type CheckPoint = {
  checkId: string;
  at: string;
  score: number;
  top3Share: number;
  coverage: number;
  keywords: number;
};

/** One point per check: the average across the keywords that check covered. */
export function checkTrend(scans: IntelScan[], gridSize: number): CheckPoint[] {
  const byCheck = new Map<string, IntelScan[]>();
  for (const scan of scans) {
    byCheck.set(scan.checkId, [...(byCheck.get(scan.checkId) ?? []), scan]);
  }
  const out: CheckPoint[] = [];
  for (const [checkId, list] of byCheck) {
    const metrics = list.flatMap((s) => {
      const m = scanMetrics(s.points, gridSize);
      return m ? [m] : [];
    });
    if (metrics.length === 0) continue;
    const mean = (pick: (m: ScanMetrics) => number) =>
      metrics.reduce((sum, m) => sum + pick(m), 0) / metrics.length;
    out.push({
      checkId,
      at: list.map((s) => s.at).reduce((a, b) => (a > b ? a : b)),
      score: Math.round(mean((m) => m.score)),
      top3Share: mean((m) => m.top3Share),
      coverage: mean((m) => m.coverage),
      keywords: metrics.length,
    });
  }
  out.sort((a, b) => a.at.localeCompare(b.at));
  return out;
}

/** A keyword's scans, newest first. */
export function scansFor(scans: IntelScan[], keyword: string): IntelScan[] {
  const mine = scans.filter((s) => s.keyword === keyword);
  mine.sort((a, b) => b.at.localeCompare(a.at));
  return mine;
}

/** The newest scan of each keyword, with the one before it. */
export function latestPerKeyword(scans: IntelScan[]) {
  const keywords = [...new Set(scans.map((s) => s.keyword))];
  return keywords.flatMap((keyword) => {
    const mine = scansFor(scans, keyword);
    return mine[0]
      ? [{ keyword, latest: mine[0], before: mine[1] ?? null }]
      : [];
  });
}
