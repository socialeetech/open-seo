import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { gscExtraProperties } from "@/db/schema";

export type GscExtraProperty = typeof gscExtraProperties.$inferSelect;

async function listByProjectId(projectId: string): Promise<GscExtraProperty[]> {
  return db
    .select()
    .from(gscExtraProperties)
    .where(eq(gscExtraProperties.projectId, projectId));
}

async function add(input: {
  projectId: string;
  organizationId: string;
  siteUrl: string;
  platform: string | null;
  platformHandle: string | null;
  connectedByUserId: string;
  gscAccountId: string;
  connectedAccountEmail: string | null;
}): Promise<GscExtraProperty> {
  const [row] = await db
    .insert(gscExtraProperties)
    .values({ id: crypto.randomUUID(), ...input })
    .onConflictDoUpdate({
      target: [gscExtraProperties.projectId, gscExtraProperties.siteUrl],
      set: {
        platform: input.platform,
        platformHandle: input.platformHandle,
        connectedByUserId: input.connectedByUserId,
        gscAccountId: input.gscAccountId,
        connectedAccountEmail: input.connectedAccountEmail,
      },
    })
    .returning();
  if (!row) throw new Error("Failed to save gsc_extra_property");
  return row;
}

async function remove(input: { projectId: string; id: string }): Promise<void> {
  await db
    .delete(gscExtraProperties)
    .where(
      and(
        eq(gscExtraProperties.projectId, input.projectId),
        eq(gscExtraProperties.id, input.id),
      ),
    );
}

export const GscExtraPropertyRepository = { listByProjectId, add, remove };
