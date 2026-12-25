import {
  and,
  between,
  eq,
  inArray,
  isNotNull,
  isNull,
  lt,
  or,
  sql,
} from "drizzle-orm";
import { db } from "@/db";
import {
  gscHistoryPages,
  gscHistoryQueries,
  historySyncState,
  projects,
  seoTasks,
} from "@/db/schema";

// Reads for the drop watch: the stored daily numbers, which projects are due,
// and the paid looks a person has approved.

async function projectDomain(projectId: string): Promise<string | null> {
  const [row] = await db
    .select({ domain: projects.domain })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);
  return row?.domain?.replace(/^https?:\/\//, "").replace(/\/.*$/, "") || null;
}

async function queryDays(
  projectId: string,
  query: string,
  from: string,
  to: string,
) {
  return db
    .select()
    .from(gscHistoryQueries)
    .where(
      and(
        eq(gscHistoryQueries.projectId, projectId),
        eq(gscHistoryQueries.query, query),
        between(gscHistoryQueries.day, from, to),
      ),
    );
}

/** Totals per search over a range. */
async function queryTotals(projectId: string, from: string, to: string) {
  return db
    .select({
      query: gscHistoryQueries.query,
      clicks: sql<number>`sum(${gscHistoryQueries.clicks})`,
      impressions: sql<number>`sum(${gscHistoryQueries.impressions})`,
      positionWeight: sql<number>`sum(${gscHistoryQueries.position} * ${gscHistoryQueries.impressions})`,
    })
    .from(gscHistoryQueries)
    .where(
      and(
        eq(gscHistoryQueries.projectId, projectId),
        between(gscHistoryQueries.day, from, to),
      ),
    )
    .groupBy(gscHistoryQueries.query);
}

/** The whole site's stored pages added up, per day. */
async function siteDays(projectId: string, from: string, to: string) {
  const rows = await db
    .select({
      day: gscHistoryPages.day,
      clicks: sql<number>`sum(${gscHistoryPages.clicks})`,
      impressions: sql<number>`sum(${gscHistoryPages.impressions})`,
      positionWeight: sql<number>`sum(${gscHistoryPages.position} * ${gscHistoryPages.impressions})`,
    })
    .from(gscHistoryPages)
    .where(
      and(
        eq(gscHistoryPages.projectId, projectId),
        between(gscHistoryPages.day, from, to),
      ),
    )
    .groupBy(gscHistoryPages.day);
  return rows.map((r) => ({
    day: r.day,
    clicks: Number(r.clicks),
    impressions: Number(r.impressions),
    position:
      Number(r.impressions) > 0
        ? Number(r.positionWeight) / Number(r.impressions)
        : 0,
  }));
}

/** Projects whose newest stored day hasn't been searched for drops yet. */
async function listUnchecked() {
  return db
    .select({
      projectId: historySyncState.projectId,
      oldestDay: historySyncState.oldestDay,
      newestDay: historySyncState.newestDay,
    })
    .from(historySyncState)
    .where(
      and(
        eq(historySyncState.source, "gsc"),
        or(
          isNull(historySyncState.dropsCheckedDay),
          lt(historySyncState.dropsCheckedDay, historySyncState.newestDay),
        ),
      ),
    );
}

async function markChecked(projectId: string, day: string) {
  await db
    .update(historySyncState)
    .set({ dropsCheckedDay: day })
    .where(
      and(
        eq(historySyncState.projectId, projectId),
        eq(historySyncState.source, "gsc"),
      ),
    );
}

/** Drops whose request was approved, with the market to search in. */
async function listApproved() {
  return db
    .select({
      id: seoTasks.id,
      projectId: seoTasks.projectId,
      query: seoTasks.query,
      proposal: seoTasks.proposal,
      evidence: seoTasks.evidence,
      approvedAt: seoTasks.updatedAt,
      organizationId: projects.organizationId,
      domain: projects.domain,
      locationCode: projects.locationCode,
      languageCode: projects.languageCode,
    })
    .from(seoTasks)
    .innerJoin(projects, eq(projects.id, seoTasks.projectId))
    .where(
      and(
        eq(seoTasks.type, "search_drop"),
        eq(seoTasks.approval, "approved"),
        inArray(seoTasks.status, ["open", "doing"]),
        isNotNull(seoTasks.query),
        isNull(projects.archivedAt),
      ),
    )
    .limit(20);
}

/** Adds what the paid look found and clears the request. */
async function saveLook(projectId: string, id: string, evidence: string[]) {
  await db
    .update(seoTasks)
    .set({
      evidence: JSON.stringify(evidence),
      proposal: null,
      approval: null,
      updatedAt: new Date().toISOString(),
    })
    .where(and(eq(seoTasks.projectId, projectId), eq(seoTasks.id, id)));
}

export const DropWatchRepository = {
  projectDomain,
  queryDays,
  queryTotals,
  siteDays,
  listUnchecked,
  markChecked,
  listApproved,
  saveLook,
};
