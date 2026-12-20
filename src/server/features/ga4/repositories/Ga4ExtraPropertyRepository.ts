import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { ga4ExtraProperties } from "@/db/schema";

export type Ga4ExtraProperty = typeof ga4ExtraProperties.$inferSelect;
type Insert = typeof ga4ExtraProperties.$inferInsert;

async function listByProjectId(projectId: string): Promise<Ga4ExtraProperty[]> {
  return db
    .select()
    .from(ga4ExtraProperties)
    .where(eq(ga4ExtraProperties.projectId, projectId));
}

/** Swaps the extras one member added for a new set; other members' stay. */
async function replaceForUser(
  projectId: string,
  userId: string,
  rows: Insert[],
): Promise<void> {
  await db
    .delete(ga4ExtraProperties)
    .where(
      and(
        eq(ga4ExtraProperties.projectId, projectId),
        eq(ga4ExtraProperties.connectedByUserId, userId),
      ),
    );
  for (const row of rows) {
    await db
      .insert(ga4ExtraProperties)
      .values(row)
      .onConflictDoNothing({
        target: [ga4ExtraProperties.projectId, ga4ExtraProperties.propertyId],
      });
  }
}

async function deleteByProjectId(projectId: string): Promise<void> {
  await db
    .delete(ga4ExtraProperties)
    .where(eq(ga4ExtraProperties.projectId, projectId));
}

export const Ga4ExtraPropertyRepository = {
  listByProjectId,
  replaceForUser,
  deleteByProjectId,
};
