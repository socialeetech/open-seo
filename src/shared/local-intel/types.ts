// What the Local Intelligence screens read: the saved grid checks for one
// business, in a compact shape so a whole history fits in one response.

export type IntelPoint = {
  id: string;
  row: number;
  col: number;
  /** 1-20 where the business showed up, null where it didn't. */
  rank: number | null;
  status: string;
};

export type IntelScan = {
  id: string;
  checkId: string;
  keyword: string;
  /** When the scan was started, ISO. */
  at: string;
  points: IntelPoint[];
};

export type IntelBusiness = {
  /** Stable across scans, unlike the row id. */
  key: string;
  title: string;
  cid: string | null;
  placeId: string | null;
  address: string | null;
  rating: number | null;
  reviews: number | null;
};

/** Who ranked where in one scan: [pointId, index into businesses, rank]. */
export type IntelLatest = {
  scanId: string;
  businesses: IntelBusiness[];
  cells: Array<[string, number, number]>;
};

/** An older scan's listings, only to see how reviews have grown since. */
export type IntelEarlier = {
  scanId: string;
  keyword: string;
  at: string;
  businesses: IntelBusiness[];
};

export type IntelTracker = {
  id: string;
  title: string;
  address: string | null;
  cid: string | null;
  placeId: string | null;
  gridSize: number;
};

export type IntelData = {
  tracker: IntelTracker;
  scans: IntelScan[];
  latest: IntelLatest[];
  earlier: IntelEarlier[];
};
