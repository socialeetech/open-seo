import { and, eq, gte } from "drizzle-orm";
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
      },
    });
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

export const GbpScoreRepository = { save, listSince };
