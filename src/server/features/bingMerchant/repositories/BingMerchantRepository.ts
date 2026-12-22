import { eq, isNull, lt, or, asc, sql } from "drizzle-orm";
import { db } from "@/db";
import { bingMerchantConnections } from "@/db/schema";

export type BingConnection = typeof bingMerchantConnections.$inferSelect;

async function getByProjectId(
  projectId: string,
): Promise<BingConnection | null> {
  const rows = await db
    .select()
    .from(bingMerchantConnections)
    .where(eq(bingMerchantConnections.projectId, projectId))
    .limit(1);
  return rows[0] ?? null;
}

async function upsert(input: {
  projectId: string;
  organizationId: string;
  storeId: string;
  customerId: string | null;
  accountId: string | null;
  refreshToken: string;
  connectedByUserId: string;
}): Promise<void> {
  await db
    .insert(bingMerchantConnections)
    .values({ id: crypto.randomUUID(), ...input })
    .onConflictDoUpdate({
      target: bingMerchantConnections.projectId,
      set: {
        organizationId: input.organizationId,
        storeId: input.storeId,
        customerId: input.customerId,
        accountId: input.accountId,
        refreshToken: input.refreshToken,
        connectedByUserId: input.connectedByUserId,
        lastError: null,
        updatedAt: sql`(current_timestamp)`,
      },
    });
}

async function saveToken(
  projectId: string,
  refreshToken: string,
): Promise<void> {
  await db
    .update(bingMerchantConnections)
    .set({ refreshToken })
    .where(eq(bingMerchantConnections.projectId, projectId));
}

async function markSynced(
  projectId: string,
  result: {
    error: string | null;
    counts?: {
      approved: number;
      pending: number;
      expiring: number;
      rejected: number;
    };
  },
): Promise<void> {
  await db
    .update(bingMerchantConnections)
    .set({
      lastSyncedAt: new Date().toISOString(),
      lastError: result.error,
      ...result.counts,
    })
    .where(eq(bingMerchantConnections.projectId, projectId));
}

/** Connections not read in the last 20 hours, oldest first. */
async function listDue(limit: number): Promise<BingConnection[]> {
  const cutoff = new Date(Date.now() - 20 * 60 * 60 * 1000).toISOString();
  return db
    .select()
    .from(bingMerchantConnections)
    .where(
      or(
        isNull(bingMerchantConnections.lastSyncedAt),
        lt(bingMerchantConnections.lastSyncedAt, cutoff),
      ),
    )
    .orderBy(asc(bingMerchantConnections.lastSyncedAt))
    .limit(limit);
}

async function remove(projectId: string): Promise<void> {
  await db
    .delete(bingMerchantConnections)
    .where(eq(bingMerchantConnections.projectId, projectId));
}

export const BingMerchantRepository = {
  getByProjectId,
  upsert,
  saveToken,
  markSynced,
  listDue,
  remove,
};
