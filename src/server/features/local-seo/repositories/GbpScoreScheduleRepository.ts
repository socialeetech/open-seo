import { eq } from "drizzle-orm";
import { db } from "@/db";
import { gbpScoreSchedules } from "@/db/schema";

export type GbpScoreSchedule = typeof gbpScoreSchedules.$inferSelect;

async function get(projectId: string): Promise<GbpScoreSchedule | null> {
  const [row] = await db
    .select()
    .from(gbpScoreSchedules)
    .where(eq(gbpScoreSchedules.projectId, projectId))
    .limit(1);
  return row ?? null;
}

async function listAll(): Promise<GbpScoreSchedule[]> {
  return db.select().from(gbpScoreSchedules);
}

async function save(row: GbpScoreSchedule): Promise<void> {
  await db
    .insert(gbpScoreSchedules)
    .values(row)
    .onConflictDoUpdate({
      target: gbpScoreSchedules.projectId,
      set: {
        frequency: row.frequency,
        cycleKey: row.cycleKey,
        cursor: row.cursor,
        done: row.done,
      },
    });
}

export const GbpScoreScheduleRepository = { get, listAll, save };
