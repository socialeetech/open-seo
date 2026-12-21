import { eq } from "drizzle-orm";
import { db } from "@/db";
import { pageScoreSchedules } from "@/db/schema";

export type PageScoreSchedule = typeof pageScoreSchedules.$inferSelect;

async function get(projectId: string): Promise<PageScoreSchedule | null> {
  const [row] = await db
    .select()
    .from(pageScoreSchedules)
    .where(eq(pageScoreSchedules.projectId, projectId))
    .limit(1);
  return row ?? null;
}

async function listAll(): Promise<PageScoreSchedule[]> {
  return db.select().from(pageScoreSchedules);
}

async function save(row: PageScoreSchedule): Promise<void> {
  await db
    .insert(pageScoreSchedules)
    .values(row)
    .onConflictDoUpdate({
      target: pageScoreSchedules.projectId,
      set: { frequency: row.frequency, cycleKey: row.cycleKey, done: row.done },
    });
}

export const PageScoreScheduleRepository = { get, listAll, save };
