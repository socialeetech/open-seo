import { asc, eq, isNull, lt, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { merchantConnections } from "@/db/schema";

export type MerchantConnection = typeof merchantConnections.$inferSelect;

async function getByProjectId(
  projectId: string,
): Promise<MerchantConnection | null> {
  const rows = await db
    .select()
    .from(merchantConnections)
    .where(eq(merchantConnections.projectId, projectId))
    .limit(1);
  return rows[0] ?? null;
}

async function upsert(input: {
  projectId: string;
  organizationId: string;
  merchantId: string;
  displayName: string | null;
  connectedByUserId: string;
  googleAccountId: string;
  connectedAccountEmail: string | null;
}): Promise<void> {
  await db
    .insert(merchantConnections)
    .values({ id: crypto.randomUUID(), ...input })
    .onConflictDoUpdate({
      target: merchantConnections.projectId,
      set: {
        organizationId: input.organizationId,
        merchantId: input.merchantId,
        displayName: input.displayName,
        connectedByUserId: input.connectedByUserId,
        googleAccountId: input.googleAccountId,
        connectedAccountEmail: input.connectedAccountEmail,
        lastError: null,
        updatedAt: sql`(current_timestamp)`,
      },
    });
}

async function markSynced(
  projectId: string,
  result: { error: string | null },
): Promise<void> {
  await db
    .update(merchantConnections)
    .set({
      lastSyncedAt: new Date().toISOString(),
      lastError: result.error,
    })
    .where(eq(merchantConnections.projectId, projectId));
}

/** Connections not read in the last day, oldest first. */
async function listDue(limit: number): Promise<MerchantConnection[]> {
  const cutoff = new Date(Date.now() - 20 * 60 * 60 * 1000).toISOString();
  return db
    .select()
    .from(merchantConnections)
    .where(
      or(
        isNull(merchantConnections.lastSyncedAt),
        lt(merchantConnections.lastSyncedAt, cutoff),
      ),
    )
    .orderBy(asc(merchantConnections.lastSyncedAt))
    .limit(limit);
}

async function deleteByProjectId(projectId: string): Promise<void> {
  await db
    .delete(merchantConnections)
    .where(eq(merchantConnections.projectId, projectId));
}

export const MerchantConnectionRepository = {
  getByProjectId,
  upsert,
  markSynced,
  listDue,
  deleteByProjectId,
};
