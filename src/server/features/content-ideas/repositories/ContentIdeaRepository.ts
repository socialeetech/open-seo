import { and, desc, eq, gte, sql } from "drizzle-orm";
import { sort } from "remeda";
import { db } from "@/db";
import {
  contentIdeaSignals,
  rankTrackingConfigs,
  rankTrackingKeywords,
  savedKeywords,
} from "@/db/schema";

export type SignalSource = "trends" | "paa";
export type SignalRow = typeof contentIdeaSignals.$inferSelect;
export type SeedKeyword = {
  keyword: string;
  locationCode: number;
  languageCode: string;
};

async function listByProject(projectId: string): Promise<SignalRow[]> {
  return db
    .select()
    .from(contentIdeaSignals)
    .where(eq(contentIdeaSignals.projectId, projectId));
}

async function listPending(projectId: string, limit: number) {
  return db
    .select()
    .from(contentIdeaSignals)
    .where(
      and(
        eq(contentIdeaSignals.projectId, projectId),
        eq(contentIdeaSignals.status, "pending"),
      ),
    )
    .limit(limit);
}

/** Rows asked for since `sinceIso`, whatever their outcome. */
async function countRequestedSince(
  projectId: string,
  source: SignalSource,
  sinceIso: string,
): Promise<number> {
  const rows = await db
    .select({ count: sql<number>`count(*)` })
    .from(contentIdeaSignals)
    .where(
      and(
        eq(contentIdeaSignals.projectId, projectId),
        eq(contentIdeaSignals.source, source),
        gte(contentIdeaSignals.requestedAt, sinceIso),
      ),
    );
  return Number(rows[0]?.count ?? 0);
}

/** Tracked keywords first (pinned, then biggest), then saved ones. */
async function listSeeds(projectId: string): Promise<SeedKeyword[]> {
  const tracked = await db
    .select({
      keyword: rankTrackingKeywords.keyword,
      locationCode: rankTrackingConfigs.locationCode,
      languageCode: rankTrackingConfigs.languageCode,
    })
    .from(rankTrackingKeywords)
    .innerJoin(
      rankTrackingConfigs,
      eq(rankTrackingKeywords.configId, rankTrackingConfigs.id),
    )
    .where(eq(rankTrackingConfigs.projectId, projectId))
    .orderBy(
      desc(rankTrackingKeywords.pinnedAt),
      desc(rankTrackingKeywords.searchVolume),
    );
  const saved = await db
    .select({
      keyword: savedKeywords.keyword,
      locationCode: savedKeywords.locationCode,
      languageCode: savedKeywords.languageCode,
    })
    .from(savedKeywords)
    .where(eq(savedKeywords.projectId, projectId));
  const seen = new Set<string>();
  const out: SeedKeyword[] = [];
  for (const row of [...tracked, ...saved]) {
    const key = row.keyword.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({ ...row, keyword: row.keyword.trim() });
  }
  return out;
}

async function markRequested(input: {
  projectId: string;
  keyword: string;
  source: SignalSource;
  taskId: string;
  requestedAt: string;
}): Promise<void> {
  await db
    .insert(contentIdeaSignals)
    .values({ id: crypto.randomUUID(), status: "pending", ...input })
    .onConflictDoUpdate({
      target: [
        contentIdeaSignals.projectId,
        contentIdeaSignals.keyword,
        contentIdeaSignals.source,
      ],
      set: {
        taskId: input.taskId,
        status: "pending",
        requestedAt: input.requestedAt,
      },
    });
}

async function markDone(input: {
  id: string;
  payload: unknown;
  collectedAt: string;
}): Promise<void> {
  await db
    .update(contentIdeaSignals)
    .set({
      status: "done",
      payload: JSON.stringify(input.payload),
      collectedAt: input.collectedAt,
    })
    .where(eq(contentIdeaSignals.id, input.id));
}

async function markFailed(id: string): Promise<void> {
  await db
    .update(contentIdeaSignals)
    .set({ status: "failed" })
    .where(eq(contentIdeaSignals.id, id));
}

/** Projects with unfinished checks, then projects that have keywords to ask about. */
async function listProjectsWithPending(limit: number): Promise<string[]> {
  const rows = await db
    .selectDistinct({ projectId: contentIdeaSignals.projectId })
    .from(contentIdeaSignals)
    .where(eq(contentIdeaSignals.status, "pending"))
    .limit(limit);
  return rows.map((row) => row.projectId);
}

/** The project whose keywords were asked about longest ago (or never). */
async function pickProjectToRefresh(): Promise<string | null> {
  const rows = await db
    .select({
      projectId: rankTrackingConfigs.projectId,
      last: sql<
        string | null
      >`(select max(requested_at) from content_idea_signals where project_id = ${rankTrackingConfigs.projectId})`,
    })
    .from(rankTrackingConfigs)
    .limit(50);
  const sorted = sort(rows, (a, b) =>
    (a.last ?? "").localeCompare(b.last ?? ""),
  );
  return sorted[0]?.projectId ?? null;
}

export const ContentIdeaRepository = {
  listProjectsWithPending,
  pickProjectToRefresh,
  listByProject,
  listPending,
  countRequestedSince,
  listSeeds,
  markRequested,
  markDone,
  markFailed,
};
