import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  localRankBusinesses,
  localRankPoints,
  localRankResults,
  localRankScans,
} from "@/db/schema";

// Reads for Local Intelligence. Callers cap how many scan ids they pass, so
// every statement stays under D1's limit on bound values.

async function getBusinesses(projectId: string, scanIds: string[]) {
  if (!scanIds.length) return [];
  return db
    .select({
      id: localRankBusinesses.id,
      scanId: localRankBusinesses.scanId,
      identity: localRankBusinesses.identity,
      title: localRankBusinesses.title,
      cid: localRankBusinesses.cid,
      placeId: localRankBusinesses.placeId,
      address: localRankBusinesses.address,
      rating: localRankBusinesses.rating,
      reviews: localRankBusinesses.reviews,
    })
    .from(localRankBusinesses)
    .innerJoin(
      localRankScans,
      eq(localRankScans.id, localRankBusinesses.scanId),
    )
    .where(
      and(
        eq(localRankScans.projectId, projectId),
        inArray(localRankBusinesses.scanId, scanIds),
      ),
    );
}

async function getCells(projectId: string, scanIds: string[]) {
  if (!scanIds.length) return [];
  return db
    .select({
      scanId: localRankPoints.scanId,
      pointId: localRankResults.pointId,
      businessId: localRankResults.businessId,
      rank: localRankResults.rank,
    })
    .from(localRankResults)
    .innerJoin(
      localRankPoints,
      eq(localRankPoints.id, localRankResults.pointId),
    )
    .innerJoin(localRankScans, eq(localRankScans.id, localRankPoints.scanId))
    .where(
      and(
        eq(localRankScans.projectId, projectId),
        inArray(localRankPoints.scanId, scanIds),
      ),
    );
}

export const LocalIntelRepository = { getBusinesses, getCells };
