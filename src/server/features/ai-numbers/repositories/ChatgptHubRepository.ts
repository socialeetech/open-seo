import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { chatgptHubEntries } from "@/db/schema";

async function list(projectId: string, limit: number) {
  return db
    .select()
    .from(chatgptHubEntries)
    .where(eq(chatgptHubEntries.projectId, projectId))
    .orderBy(desc(chatgptHubEntries.weekStart))
    .limit(limit);
}

async function upsert(row: typeof chatgptHubEntries.$inferInsert) {
  await db
    .insert(chatgptHubEntries)
    .values(row)
    .onConflictDoUpdate({
      target: [chatgptHubEntries.projectId, chatgptHubEntries.weekStart],
      set: { shown: row.shown, clicks: row.clicks },
    });
}

async function remove(projectId: string, id: string) {
  await db
    .delete(chatgptHubEntries)
    .where(
      sql`${chatgptHubEntries.projectId} = ${projectId} and ${chatgptHubEntries.id} = ${id}`,
    );
}

export const ChatgptHubRepository = { list, upsert, remove };
