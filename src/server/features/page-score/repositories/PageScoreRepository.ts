import { and, eq, gte, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { DB_BATCH_SIZE, runBatch } from "@/db/runBatch";
import {
  gscConnections,
  pageScoreSnapshots,
  projectWordpressSources,
} from "@/db/schema";

export type PageScoreSnapshot = typeof pageScoreSnapshots.$inferSelect;

// 7 columns a row, and D1 allows about 100 bound parameters a statement.
const ROWS_PER_STATEMENT = 12;

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size)
    out.push(items.slice(i, i + size));
  return out;
}

/** One row per page per day: scoring twice in a day keeps the latest. */
async function saveMany(rows: PageScoreSnapshot[]): Promise<void> {
  const statements = chunk(rows, ROWS_PER_STATEMENT).map(
    (part) => (tx: Parameters<Parameters<typeof runBatch>[0]>[0]) =>
      tx
        .insert(pageScoreSnapshots)
        .values(part)
        .onConflictDoUpdate({
          target: [
            pageScoreSnapshots.projectId,
            pageScoreSnapshots.day,
            pageScoreSnapshots.page,
          ],
          set: {
            url: sql`excluded.url`,
            title: sql`excluded.title`,
            score: sql`excluded.score`,
            checks: sql`excluded.checks`,
          },
        }),
  );
  for (const group of chunk(statements, DB_BATCH_SIZE)) {
    await runBatch((tx) => group.map((make) => make(tx)));
  }
}

async function listSince(projectId: string, fromDay: string) {
  return db
    .select()
    .from(pageScoreSnapshots)
    .where(
      and(
        eq(pageScoreSnapshots.projectId, projectId),
        gte(pageScoreSnapshots.day, fromDay),
      ),
    );
}

/** Snapshots older than a day are kept for the trend, but not forever. */
async function deleteBefore(projectId: string, day: string) {
  await db
    .delete(pageScoreSnapshots)
    .where(
      and(
        eq(pageScoreSnapshots.projectId, projectId),
        lt(pageScoreSnapshots.day, day),
      ),
    );
}

/** Projects that have pages to score: a WordPress site or Search Console. */
async function listScorableProjectIds(): Promise<string[]> {
  const [wordpress, gsc] = await Promise.all([
    db
      .select({ projectId: projectWordpressSources.projectId })
      .from(projectWordpressSources),
    db.select({ projectId: gscConnections.projectId }).from(gscConnections),
  ]);
  return [...new Set([...wordpress, ...gsc].map((row) => row.projectId))];
}

export const PageScoreRepository = {
  saveMany,
  listSince,
  deleteBefore,
  listScorableProjectIds,
};
