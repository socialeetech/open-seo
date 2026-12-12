import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  localRankBusinesses,
  localRankPoints,
  localRankResults,
  localRankScans,
  projects,
} from "@/db/schema";

// Reads for the local audit. Scan ids are capped by the caller, so each
// statement stays well under D1's bound-value limit.

async function getPoints(projectId: string, scanIds: string[]) {
  if (!scanIds.length) return [];
  return db
    .select({
      scanId: localRankPoints.scanId,
      id: localRankPoints.id,
      row: localRankPoints.row,
      col: localRankPoints.col,
      status: localRankPoints.status,
      rank: localRankPoints.rank,
      resultsCount: localRankPoints.resultsCount,
    })
    .from(localRankPoints)
    .innerJoin(localRankScans, eq(localRankScans.id, localRankPoints.scanId))
    .where(
      and(
        eq(localRankScans.projectId, projectId),
        inArray(localRankPoints.scanId, scanIds),
      ),
    )
    .orderBy(asc(localRankPoints.row), asc(localRankPoints.col));
}

async function getResults(projectId: string, scanIds: string[]) {
  if (!scanIds.length) return [];
  return db
    .select({
      scanId: localRankPoints.scanId,
      pointId: localRankResults.pointId,
      id: localRankBusinesses.id,
      title: localRankBusinesses.title,
      cid: localRankBusinesses.cid,
      placeId: localRankBusinesses.placeId,
      address: localRankBusinesses.address,
      rating: localRankBusinesses.rating,
      reviews: localRankBusinesses.reviews,
      rank: localRankResults.rank,
    })
    .from(localRankResults)
    .innerJoin(
      localRankPoints,
      eq(localRankPoints.id, localRankResults.pointId),
    )
    .innerJoin(localRankScans, eq(localRankScans.id, localRankPoints.scanId))
    .innerJoin(
      localRankBusinesses,
      eq(localRankBusinesses.id, localRankResults.businessId),
    )
    .where(
      and(
        eq(localRankScans.projectId, projectId),
        inArray(localRankPoints.scanId, scanIds),
      ),
    );
}

async function getProjectDomain(projectId: string) {
  const row = (
    await db
      .select({ domain: projects.domain })
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1)
  )[0];
  return row?.domain ?? null;
}

export const LocalAuditRepository = {
  getPoints,
  getResults,
  getProjectDomain,
};
