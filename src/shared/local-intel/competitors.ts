import { isOwn } from "@/shared/local-seo-audit/analyze";
import { sectorOf, type Sector } from "./visibility";
import type {
  IntelBusiness,
  IntelData,
  IntelEarlier,
  IntelScan,
  IntelTracker,
} from "./types";

const NOT_RANKED = 21;
const TOP3 = 3;
const DAY = 86_400_000;
const MIN_DAYS_FOR_PACE = 5;

export type HeadToHead = {
  /** Cells where we rank and they don't, or we rank higher. */
  wins: number;
  losses: number;
  ties: number;
  /** Cells where they hold a top-3 spot and we don't. */
  takeovers: number;
};

export type LeagueRow = {
  key: string;
  title: string;
  address: string | null;
  own: boolean;
  /** Keyword-and-place cells this business ranked in. */
  found: number;
  top3: number;
  keywords: number;
  coverage: number;
  top3Share: number;
  avgRankAll: number;
  rating: number | null;
  reviews: number | null;
  /** New reviews per month, from the oldest saved check to the latest. */
  reviewPace: number | null;
  versus: HeadToHead | null;
};

export type League = {
  /** Keyword-and-place cells that finished, the base for every share. */
  cells: number;
  own: LeagueRow;
  rivals: LeagueRow[];
};

type Acc = {
  business: IntelBusiness;
  ranks: Map<string, number>;
  keywords: Set<string>;
};

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values];
  sorted.sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? (sorted[mid] ?? null)
    : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

/** Reviews gained per month, per business, the middle across keywords. */
function reviewPace(
  data: IntelData,
  latestBy: Map<string, { at: string; byKey: Map<string, IntelBusiness> }>,
): Map<string, number> {
  const samples = new Map<string, number[]>();
  const oldest = new Map<string, IntelEarlier>();
  for (const earlier of data.earlier) {
    const seen = oldest.get(earlier.keyword);
    if (!seen || earlier.at < seen.at) oldest.set(earlier.keyword, earlier);
  }
  for (const [keyword, earlier] of oldest) {
    const latest = latestBy.get(keyword);
    if (!latest) continue;
    const days =
      (new Date(latest.at).getTime() - new Date(earlier.at).getTime()) / DAY;
    if (days < MIN_DAYS_FOR_PACE) continue;
    for (const old of earlier.businesses) {
      const now = latest.byKey.get(old.key);
      if (old.reviews === null || now?.reviews == null) continue;
      const list = samples.get(old.key) ?? [];
      list.push(((now.reviews - old.reviews) / days) * 30);
      samples.set(old.key, list);
    }
  }
  const out = new Map<string, number>();
  for (const [key, list] of samples) {
    const mid = median(list);
    if (mid !== null) out.set(key, Math.round(mid * 10) / 10);
  }
  return out;
}

function rowOf(acc: Acc, own: boolean, cells: number): LeagueRow {
  const ranks = [...acc.ranks.values()];
  const top3 = ranks.filter((r) => r <= TOP3).length;
  return {
    key: acc.business.key,
    title: acc.business.title,
    address: acc.business.address,
    own,
    found: ranks.length,
    top3,
    keywords: acc.keywords.size,
    coverage: cells ? ranks.length / cells : 0,
    top3Share: cells ? top3 / cells : 0,
    avgRankAll: cells
      ? (ranks.reduce((s, r) => s + r, 0) +
          (cells - ranks.length) * NOT_RANKED) /
        cells
      : NOT_RANKED,
    rating: acc.business.rating,
    reviews: acc.business.reviews,
    reviewPace: null,
    versus: null,
  };
}

function versus(
  own: Map<string, number>,
  rival: Map<string, number>,
  cells: string[],
): HeadToHead {
  const out: HeadToHead = { wins: 0, losses: 0, ties: 0, takeovers: 0 };
  for (const cell of cells) {
    const mine = own.get(cell) ?? NOT_RANKED;
    const theirs = rival.get(cell) ?? NOT_RANKED;
    if (mine === theirs) {
      if (mine !== NOT_RANKED) out.ties += 1;
    } else if (mine < theirs) out.wins += 1;
    else out.losses += 1;
    if (theirs <= TOP3 && mine > TOP3) out.takeovers += 1;
  }
  return out;
}

/**
 * Everyone who showed up on the latest check, scored the same way across every
 * keyword and place. "Cells" are a keyword at a grid point, so a business that
 * ranks for two of four keywords everywhere has a coverage of one half.
 */
export function buildLeague(tracker: IntelTracker, data: IntelData): League {
  const newest = new Map<string, IntelScan>();
  for (const scan of data.scans) {
    const seen = newest.get(scan.keyword);
    if (!seen || scan.at > seen.at) newest.set(scan.keyword, scan);
  }
  const usable = new Map<string, IntelScan>();
  for (const scan of newest.values()) {
    if (data.latest.some((l) => l.scanId === scan.id))
      usable.set(scan.id, scan);
  }
  const cellIds: string[] = [];
  const doneByScan = new Map<string, Set<string>>();
  for (const scan of usable.values()) {
    const done = new Set(
      scan.points.filter((p) => p.status === "completed").map((p) => p.id),
    );
    doneByScan.set(scan.id, done);
    for (const id of done) cellIds.push(`${scan.id}:${id}`);
  }

  const accs = new Map<string, Acc>();
  const latestBy = new Map<
    string,
    { at: string; byKey: Map<string, IntelBusiness> }
  >();
  let ownKey: string | null = null;
  for (const latest of data.latest) {
    const scan = usable.get(latest.scanId);
    const done = doneByScan.get(latest.scanId);
    if (!scan || !done) continue;
    latestBy.set(scan.keyword, {
      at: scan.at,
      byKey: new Map(latest.businesses.map((b) => [b.key, b])),
    });
    for (const [pointId, index, rank] of latest.cells) {
      const business = latest.businesses[index];
      if (!business || !done.has(pointId)) continue;
      const acc = accs.get(business.key) ?? {
        business,
        ranks: new Map<string, number>(),
        keywords: new Set<string>(),
      };
      acc.ranks.set(`${scan.id}:${pointId}`, rank);
      acc.keywords.add(scan.keyword);
      accs.set(business.key, acc);
      if (ownKey === null && isOwn(tracker, business)) ownKey = business.key;
    }
  }

  const cells = cellIds.length;
  const pace = reviewPace(data, latestBy);
  const ownAcc = ownKey ? accs.get(ownKey) : undefined;
  const own = rowOf(
    ownAcc ?? {
      business: {
        key: "own",
        title: tracker.title,
        cid: tracker.cid,
        placeId: tracker.placeId,
        address: tracker.address,
        rating: null,
        reviews: null,
      },
      ranks: new Map(),
      keywords: new Set(),
    },
    true,
    cells,
  );
  own.reviewPace = pace.get(own.key) ?? null;
  const ownRanks = ownAcc?.ranks ?? new Map<string, number>();
  const rivals = [...accs.values()]
    .filter((acc) => acc.business.key !== ownKey)
    .map((acc) => {
      const row = rowOf(acc, false, cells);
      row.reviewPace = pace.get(row.key) ?? null;
      row.versus = versus(ownRanks, acc.ranks, cellIds);
      return row;
    });
  rivals.sort(
    (a, b) =>
      (b.versus?.takeovers ?? 0) - (a.versus?.takeovers ?? 0) ||
      b.top3 - a.top3 ||
      a.avgRankAll - b.avgRankAll,
  );
  return { cells, own, rivals };
}

export type SectorLead = {
  sector: Sector;
  /** Cells in this direction. */
  cells: number;
  ownTop3: number;
  /** Who holds the most top-3 spots here, if not us. */
  leader: { title: string; top3: number } | null;
};

/** For each compass direction, who is winning there. */
export function sectorLeaders(
  tracker: IntelTracker,
  data: IntelData,
): SectorLead[] {
  const newest = new Map<string, IntelScan>();
  for (const scan of data.scans) {
    const seen = newest.get(scan.keyword);
    if (!seen || scan.at > seen.at) newest.set(scan.keyword, scan);
  }
  const perSector = new Map<
    Sector,
    {
      cells: number;
      own: number;
      others: Map<string, { title: string; top3: number }>;
    }
  >();
  for (const latest of data.latest) {
    const scan = [...newest.values()].find((s) => s.id === latest.scanId);
    if (!scan) continue;
    const sectorByPoint = new Map<string, Sector>();
    for (const p of scan.points) {
      const sector =
        p.status === "completed" ? sectorOf(p, tracker.gridSize) : null;
      if (sector) sectorByPoint.set(p.id, sector);
    }
    for (const sector of sectorByPoint.values()) {
      const entry = perSector.get(sector) ?? {
        cells: 0,
        own: 0,
        others: new Map(),
      };
      entry.cells += 1;
      perSector.set(sector, entry);
    }
    for (const [pointId, index, rank] of latest.cells) {
      const sector = sectorByPoint.get(pointId);
      const business = latest.businesses[index];
      if (!sector || !business || rank > TOP3) continue;
      const entry = perSector.get(sector);
      if (!entry) continue;
      if (isOwn(tracker, business)) entry.own += 1;
      else {
        const other = entry.others.get(business.key) ?? {
          title: business.title,
          top3: 0,
        };
        other.top3 += 1;
        entry.others.set(business.key, other);
      }
    }
  }
  const out: SectorLead[] = [];
  for (const [sector, entry] of perSector) {
    const leaders = [...entry.others.values()];
    leaders.sort((a, b) => b.top3 - a.top3);
    out.push({
      sector,
      cells: entry.cells,
      ownTop3: entry.own,
      leader: leaders[0] ?? null,
    });
  }
  out.sort((a, b) => a.sector.localeCompare(b.sector));
  return out;
}
