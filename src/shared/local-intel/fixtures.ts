import type {
  IntelBusiness,
  IntelData,
  IntelLatest,
  IntelPoint,
  IntelScan,
  IntelTracker,
} from "./types";

// Builders for tests: a 3x3 grid, row 0 north, so p0..p8 read like the map.

export const tracker: IntelTracker = {
  id: "t1",
  title: "Rangoli Clinic",
  address: "Ahmedabad",
  cid: "own-cid",
  placeId: null,
  gridSize: 3,
};

export const business = (
  key: string,
  over: Partial<IntelBusiness> = {},
): IntelBusiness => ({
  key,
  title: key,
  cid: key === "own" ? "own-cid" : null,
  placeId: null,
  address: null,
  rating: 4.5,
  reviews: 100,
  ...over,
});

export function points(): IntelPoint[] {
  return Array.from({ length: 9 }, (_, i) => ({
    id: `p${i}`,
    row: Math.floor(i / 3),
    col: i % 3,
    rank: null,
    status: "completed",
  }));
}

/** ranks[businessKey] is a 9-long list of that business's rank per point. */
export function scanWith(input: {
  id?: string;
  checkId?: string;
  keyword?: string;
  at?: string;
  ranks: Record<string, Array<number | null>>;
  businesses?: Record<string, Partial<IntelBusiness>>;
}): { scan: IntelScan; latest: IntelLatest } {
  const id = input.id ?? "s1";
  const keys = Object.keys(input.ranks);
  const businesses = keys.map((k) => business(k, input.businesses?.[k]));
  const cells: IntelLatest["cells"] = [];
  const pts = points();
  keys.forEach((key, index) => {
    (input.ranks[key] ?? []).forEach((rank, i) => {
      if (rank !== null) cells.push([`p${i}`, index, rank]);
    });
  });
  // The tracked business's own rank per point is what the grid shows.
  const own = input.ranks.own ?? [];
  for (const [i, p] of pts.entries()) p.rank = own[i] ?? null;
  return {
    scan: {
      id,
      checkId: input.checkId ?? "c1",
      keyword: input.keyword ?? "ivf",
      at: input.at ?? "2026-12-01T00:00:00Z",
      points: pts,
    },
    latest: { scanId: id, businesses, cells },
  };
}

export function dataFrom(
  ...built: Array<{ scan: IntelScan; latest: IntelLatest }>
): IntelData {
  return {
    tracker,
    scans: built.map((b) => b.scan),
    latest: built.map((b) => b.latest),
    earlier: [],
  };
}
