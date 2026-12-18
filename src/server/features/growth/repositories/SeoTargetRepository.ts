import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { seoTargets } from "@/db/schema";

async function list(projectId: string) {
  return db
    .select()
    .from(seoTargets)
    .where(eq(seoTargets.projectId, projectId))
    .orderBy(asc(seoTargets.createdAt));
}

async function insert(row: typeof seoTargets.$inferInsert) {
  await db.insert(seoTargets).values(row);
}

async function remove(projectId: string, id: string) {
  await db
    .delete(seoTargets)
    .where(and(eq(seoTargets.projectId, projectId), eq(seoTargets.id, id)));
}

export const SeoTargetRepository = { list, insert, remove };
