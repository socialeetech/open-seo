import { and, desc, eq, gte, isNotNull, lt } from "drizzle-orm";
import { db } from "@/db";
import { gbpScoreSnapshots } from "@/db/schema";

export type GbpScoreSnapshot = typeof gbpScoreSnapshots.$inferSelect;

/** One row per profile per day: reading the scorecard twice in a day keeps the latest. */
async function save(input: Omit<GbpScoreSnapshot, "id">): Promise<void> {
  await db
    .insert(gbpScoreSnapshots)
    .values({ id: crypto.randomUUID(), ...input })
    .onConflictDoUpdate({
      target: [
        gbpScoreSnapshots.projectId,
        gbpScoreSnapshots.locationName,
        gbpScoreSnapshots.day,
      ],
      set: {
        title: input.title,
        score: input.score,
        checks: input.checks,
        detail: input.detail,
      },
    });
  // Only the latest run keeps its full detail; older days keep the score.
  await db
    .update(gbpScoreSnapshots)
    .set({ detail: null })
    .where(
      and(
        eq(gbpScoreSnapshots.projectId, input.projectId),
        eq(gbpScoreSnapshots.locationName, input.locationName),
        lt(gbpScoreSnapshots.day, input.day),
      ),
    );
}

/** The newest saved run for a profile that kept its detail. */
async function latestDetail(projectId: string, locationName: string) {
  const [row] = await db
    .select({ day: gbpScoreSnapshots.day, detail: gbpScoreSnapshots.detail })
    .from(gbpScoreSnapshots)
    .where(
      and(
        eq(gbpScoreSnapshots.projectId, projectId),
        eq(gbpScoreSnapshots.locationName, locationName),
        isNotNull(gbpScoreSnapshots.detail),
      ),
    )
    .orderBy(desc(gbpScoreSnapshots.day))
    .limit(1);
  return row ?? null;
}

async function listSince(projectId: string, fromDay: string) {
  return db
    .select()
    .from(gbpScoreSnapshots)
    .where(
      and(
        eq(gbpScoreSnapshots.projectId, projectId),
        gte(gbpScoreSnapshots.day, fromDay),
      ),
    );
}

export const GbpScoreRepository = { save, listSince, latestDetail };
