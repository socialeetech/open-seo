import { AppError } from "@/server/lib/errors";
import { publicFetch } from "@/server/lib/public-fetch";
import { readBoundedText } from "@/server/lib/scrape";
import { normalizeAndValidateStartUrl } from "@/server/lib/audit/url-policy";
import { LocalSeoRepository as repo } from "@/server/features/local-seo/repositories/LocalSeoRepository";
import { LocalAuditRepository } from "@/server/features/local-seo/repositories/localAuditQueries";
import {
  analyzeLocal,
  type AuditPoint,
  type AuditResult,
  type AuditScan,
} from "@/shared/local-seo-audit/analyze";
import { checkSite } from "@/shared/local-seo-audit/siteChecks";
import { LocalScanStatus } from "@/shared/local-seo";

// Most keywords audited at once. Each adds a scan of up to 25 points with up
// to 20 listings each, and the latest check is the one that says what to do.
const MAX_KEYWORDS = 10;
const FETCH_TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 3;
const USER_AGENT = "OpenSEO-LocalAudit/1.0";
const USABLE = new Set<string>([
  LocalScanStatus.Completed,
  LocalScanStatus.Partial,
]);

async function requireTracker(projectId: string, trackerId: string) {
  const tracker = await repo.getTracker(projectId, trackerId);
  if (!tracker)
    throw new AppError(
      "VALIDATION_ERROR",
      "Local SEO tracker not found in this project.",
    );
  return tracker;
}

function byScan<T extends { scanId: string }>(rows: T[]) {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const list = map.get(row.scanId) ?? [];
    list.push(row);
    map.set(row.scanId, list);
  }
  return map;
}

/** What to change, from the rank results already saved. Costs no API calls. */
async function getAudit(projectId: string, trackerId: string) {
  const tracker = await requireTracker(projectId, trackerId);
  const [keywords, checks] = await Promise.all([
    repo.getKeywords(trackerId),
    repo.listChecks(projectId, trackerId),
  ]);
  const scans = await repo.listScans(
    projectId,
    trackerId,
    checks.map((c) => c.id),
  );
  // listScans is newest first. Per keyword: the newest usable scan, and the one before.
  const picks = keywords.slice(0, MAX_KEYWORDS).flatMap((keyword) => {
    const mine = scans.filter(
      (s) => s.keywordId === keyword.id && USABLE.has(s.status),
    );
    return mine[0]
      ? [{ keyword: keyword.keyword, latest: mine[0], before: mine[1] ?? null }]
      : [];
  });
  if (!picks.length) {
    return { audit: { keywords: [], findings: [] }, checkedAt: null };
  }
  const latestIds = picks.map((p) => p.latest.id);
  const beforeIds = picks.flatMap((p) => (p.before ? [p.before.id] : []));
  const [points, results] = await Promise.all([
    LocalAuditRepository.getPoints(projectId, [...latestIds, ...beforeIds]),
    LocalAuditRepository.getResults(projectId, latestIds),
  ]);
  const pointsByScan = byScan(points);
  const resultsByScan = byScan(results);
  const toPoints = (scanId: string): AuditPoint[] =>
    (pointsByScan.get(scanId) ?? []).map((p) => ({
      id: p.id,
      row: p.row,
      col: p.col,
      status: p.status,
      rank: p.rank,
      resultsCount: p.resultsCount,
    }));
  const toResults = (scanId: string): AuditResult[] =>
    (resultsByScan.get(scanId) ?? []).map((r) => ({
      pointId: r.pointId,
      id: r.id,
      title: r.title,
      cid: r.cid,
      placeId: r.placeId,
      address: r.address,
      rating: r.rating,
      reviews: r.reviews,
      rank: r.rank,
    }));
  const latestScans: AuditScan[] = picks.map((p) => ({
    keyword: p.keyword,
    points: toPoints(p.latest.id),
    results: toResults(p.latest.id),
  }));
  const previous: AuditScan[] = picks.flatMap((p) =>
    p.before
      ? [{ keyword: p.keyword, points: toPoints(p.before.id), results: [] }]
      : [],
  );
  return {
    audit: analyzeLocal({
      tracker: {
        title: tracker.title,
        cid: tracker.cid,
        placeId: tracker.placeId,
        gridSize: tracker.gridSize,
      },
      scans: latestScans,
      previous,
    }),
    checkedAt: picks[0].latest.createdAt,
  };
}

async function fetchHomepage(start: string): Promise<string> {
  let current = await normalizeAndValidateStartUrl(start);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let response: Response;
    try {
      response = await publicFetch(current, {
        redirect: "manual",
        headers: { "user-agent": USER_AGENT, accept: "text/html" },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
    } catch {
      throw new AppError(
        "UPSTREAM_UNAVAILABLE",
        "Couldn't reach that website.",
      );
    }
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      await response.body?.cancel();
      // Every hop goes through the same address checks as the first.
      current = await normalizeAndValidateStartUrl(
        new URL(location, current).toString(),
      );
      continue;
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new AppError(
        "UPSTREAM_UNAVAILABLE",
        `The website answered with ${response.status}.`,
      );
    }
    const html = await readBoundedText(response);
    if (html === null)
      throw new AppError("UPSTREAM_UNAVAILABLE", "The page was too large.");
    return html;
  }
  throw new AppError("UPSTREAM_UNAVAILABLE", "Too many redirects.");
}

/** Reads the homepage once and checks it against the listing. No API cost. */
async function checkWebsite(
  projectId: string,
  trackerId: string,
  website: string | undefined,
) {
  const tracker = await requireTracker(projectId, trackerId);
  const target =
    website?.trim() || (await LocalAuditRepository.getProjectDomain(projectId));
  if (!target)
    throw new AppError(
      "VALIDATION_ERROR",
      "Enter the business's website to check it.",
    );
  const [html, keywords] = await Promise.all([
    fetchHomepage(target),
    repo.getKeywords(trackerId),
  ]);
  return {
    website: target,
    findings: checkSite({
      html,
      businessName: tracker.title,
      address: tracker.address,
      keywords: keywords.slice(0, MAX_KEYWORDS).map((k) => k.keyword),
    }),
  };
}

export const LocalAuditService = { getAudit, checkWebsite, fetchHomepage };
