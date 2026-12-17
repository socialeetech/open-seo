import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { pagespeedRuns, projects, projectWordpressPages } from "@/db/schema";

async function listRuns(projectId: string, limit: number) {
  return db
    .select()
    .from(pagespeedRuns)
    .where(eq(pagespeedRuns.projectId, projectId))
    .orderBy(desc(pagespeedRuns.checkedAt))
    .limit(limit);
}

async function insertRun(row: typeof pagespeedRuns.$inferInsert) {
  await db.insert(pagespeedRuns).values(row);
}

async function getDomain(projectId: string): Promise<string | null> {
  const rows = await db
    .select({ domain: projects.domain })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);
  return rows[0]?.domain ?? null;
}

/** Pages worth checking: service pages first, then posts. */
async function listCandidateUrls(projectId: string, limit: number) {
  const rows = await db
    .select({
      url: projectWordpressPages.url,
      wpType: projectWordpressPages.wpType,
    })
    .from(projectWordpressPages)
    .where(and(eq(projectWordpressPages.projectId, projectId)))
    .limit(limit);
  return rows;
}

export const PageSpeedRepository = {
  listRuns,
  insertRun,
  getDomain,
  listCandidateUrls,
};
