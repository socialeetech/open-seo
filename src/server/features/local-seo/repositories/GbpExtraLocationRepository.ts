import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { gbpExtraLocations } from "@/db/schema";

export type GbpExtraLocation = typeof gbpExtraLocations.$inferSelect;
type Insert = typeof gbpExtraLocations.$inferInsert;

const INSERT_CHUNK = 10;

async function listByProjectId(projectId: string): Promise<GbpExtraLocation[]> {
  return db
    .select()
    .from(gbpExtraLocations)
    .where(eq(gbpExtraLocations.projectId, projectId));
}

/** Swaps the extra locations one member added for a new set. */
async function replaceForUser(
  projectId: string,
  userId: string,
  rows: Insert[],
): Promise<void> {
  await db
    .delete(gbpExtraLocations)
    .where(
      and(
        eq(gbpExtraLocations.projectId, projectId),
        eq(gbpExtraLocations.connectedByUserId, userId),
      ),
    );
  // A statement holds at most 100 bound values and a row has nine.
  for (let i = 0; i < rows.length; i += INSERT_CHUNK) {
    await db
      .insert(gbpExtraLocations)
      .values(rows.slice(i, i + INSERT_CHUNK))
      .onConflictDoNothing({
        target: [gbpExtraLocations.projectId, gbpExtraLocations.locationName],
      });
  }
}

/** Every project that has extra profiles linked, once each. */
async function listProjectIds(): Promise<string[]> {
  const rows = await db
    .selectDistinct({ projectId: gbpExtraLocations.projectId })
    .from(gbpExtraLocations);
  return rows.map((r) => r.projectId);
}

export const GbpExtraLocationRepository = {
  listByProjectId,
  listProjectIds,
  replaceForUser,
};
