// Reads saved local rank scans and says what to change. Everything here comes
// from data the grid checks already saved, so it costs nothing to run. The
// thresholds are rules of thumb, stated in each finding's evidence, not
// Google numbers. "basis" says how well backed the advice is:
//   google   - Google's own local ranking guidance (relevance, distance,
//              prominence; review count and score count toward prominence)
//   practice - widely used local SEO practice no engine has confirmed
//   data     - what this tracker's own results show

import { keywordFindings } from "./findings";
import type {
  AuditScan,
  Severity,
  AuditTracker,
  AuditPoint,
  AuditResult,
  KeywordAudit,
  LocalAudit,
  Rival,
} from "./types";

export type {
  AuditPoint,
  AuditResult,
  AuditScan,
  AuditTracker,
  Basis,
  Finding,
  KeywordAudit,
  LocalAudit,
} from "./types";

const MAX_RIVALS = 5;
const TOP3 = 3;

function norm(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

export function isOwn(
  tracker: AuditTracker,
  result: Pick<AuditResult, "cid" | "placeId" | "title">,
): boolean {
  if (tracker.cid && result.cid === tracker.cid) return true;
  if (tracker.placeId && result.placeId === tracker.placeId) return true;
  return norm(result.title) === norm(tracker.title);
}

export function auditKeyword(
  tracker: AuditTracker,
  scan: AuditScan,
): KeywordAudit {
  const done = scan.points.filter((p) => p.status === "completed");
  const found = done.filter((p) => p.rank !== null);
  const top3 = found.filter((p) => (p.rank ?? 99) <= TOP3);
  const middle = (tracker.gridSize - 1) / 2;
  const center = scan.points.find(
    (p) => p.row === Math.round(middle) && p.col === Math.round(middle),
  );

  const ringOf = (p: AuditPoint) =>
    Math.max(Math.abs(p.row - middle), Math.abs(p.col - middle));
  const ringMap = new Map<number, { found: number; total: number }>();
  for (const p of done) {
    const ring = Math.ceil(ringOf(p));
    const entry = ringMap.get(ring) ?? { found: 0, total: 0 };
    entry.total += 1;
    if (p.rank !== null) entry.found += 1;
    ringMap.set(ring, entry);
  }
  const rings = [...ringMap].map(([ring, v]) => ({ ring, ...v }));
  rings.sort((a, b) => a.ring - b.ring);

  const doneIds = new Set(done.map((p) => p.id));
  const byBusiness = new Map<
    string,
    { sample: AuditResult; ranks: number[]; top3: number; own: boolean }
  >();
  let own: KeywordAudit["own"] = null;
  for (const result of scan.results) {
    if (!doneIds.has(result.pointId)) continue;
    const mine = isOwn(tracker, result);
    if (mine && own === null) {
      own = { rating: result.rating, reviews: result.reviews };
    }
    const entry = byBusiness.get(result.id) ?? {
      sample: result,
      ranks: [],
      top3: 0,
      own: mine,
    };
    entry.ranks.push(result.rank);
    if (result.rank <= TOP3) entry.top3 += 1;
    byBusiness.set(result.id, entry);
  }
  const rivals: Rival[] = [...byBusiness.values()]
    .filter((entry) => !entry.own)
    .map((entry) => ({
      title: entry.sample.title,
      address: entry.sample.address,
      top3Points: entry.top3,
      points: entry.ranks.length,
      avgRank:
        entry.ranks.reduce((sum, rank) => sum + rank, 0) / entry.ranks.length,
      rating: entry.sample.rating,
      reviews: entry.sample.reviews,
    }));
  const ranked = [...rivals];
  ranked.sort(
    (a, b) =>
      b.top3Points - a.top3Points ||
      b.points - a.points ||
      a.avgRank - b.avgRank,
  );

  return {
    keyword: scan.keyword,
    done: done.length,
    found: found.length,
    top3: top3.length,
    avgRank: found.length
      ? found.reduce((sum, p) => sum + (p.rank ?? 0), 0) / found.length
      : null,
    centerRank: center?.rank ?? null,
    centerListings: center?.resultsCount ?? null,
    rings,
    own,
    rivals: ranked.slice(0, MAX_RIVALS),
  };
}

const SEVERITY_ORDER: Record<Severity, number> = { high: 0, medium: 1, low: 2 };

export function analyzeLocal({
  tracker,
  scans,
  previous,
}: {
  tracker: AuditTracker;
  scans: AuditScan[];
  /** The scans of the check before, matched by keyword. */
  previous: AuditScan[];
}): LocalAudit {
  const keywords = scans.map((scan) => auditKeyword(tracker, scan));
  const before = new Map(
    previous.map((scan) => [scan.keyword, auditKeyword(tracker, scan)]),
  );
  const findings = scans.flatMap((scan, index) =>
    keywordFindings(
      tracker,
      keywords[index],
      scan,
      before.get(scan.keyword) ?? null,
    ),
  );
  findings.sort(
    (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity],
  );
  return { keywords, findings };
}
