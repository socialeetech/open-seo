import { and, asc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  projectChangeLog,
  projectWordpressPages,
  projectWordpressSources,
} from "@/db/schema";

// Backing store for the WordPress sync. All reads and writes are scoped by
// projectId. D1 caps bound parameters per statement (100), so every bulk write
// is chunked by what one row costs.

async function getSource(projectId: string) {
  const rows = await db
    .select()
    .from(projectWordpressSources)
    .where(eq(projectWordpressSources.projectId, projectId))
    .limit(1);
  return rows[0] ?? null;
}

async function listSources(limit: number) {
  return db.select().from(projectWordpressSources).limit(limit);
}

async function saveSource(projectId: string, siteUrl: string) {
  const existing = await getSource(projectId);
  if (existing?.siteUrl === siteUrl) return existing.id;
  if (existing) {
    // A different site: its page history means nothing here.
    await deleteSource(projectId);
  }
  const id = crypto.randomUUID();
  await db.insert(projectWordpressSources).values({ id, projectId, siteUrl });
  return id;
}

async function deleteSource(projectId: string) {
  await db
    .delete(projectWordpressPages)
    .where(eq(projectWordpressPages.projectId, projectId));
  await db
    .delete(projectWordpressSources)
    .where(eq(projectWordpressSources.projectId, projectId));
}

async function setSourceStatus(
  projectId: string,
  status: {
    lastSyncedAt?: string;
    lastError: string | null;
    unreadPages?: number;
  },
) {
  await db
    .update(projectWordpressSources)
    .set(status)
    .where(eq(projectWordpressSources.projectId, projectId));
}

/** Sources with pages still to read, for the scheduled catch-up. */
async function listSourcesWithUnread(limit: number) {
  return db
    .select()
    .from(projectWordpressSources)
    .where(gt(projectWordpressSources.unreadPages, 0))
    .limit(limit);
}

async function listPageIds(projectId: string) {
  const rows = await db
    .select({ wpId: projectWordpressPages.wpId })
    .from(projectWordpressPages)
    .where(eq(projectWordpressPages.projectId, projectId));
  return new Set(rows.map((row) => row.wpId));
}

async function countPages(projectId: string) {
  const rows = await db
    .select({ id: projectWordpressPages.id })
    .from(projectWordpressPages)
    .where(eq(projectWordpressPages.projectId, projectId));
  return rows.length;
}

async function countPagesWithoutDetails(projectId: string) {
  const rows = await db
    .select({ id: projectWordpressPages.id })
    .from(projectWordpressPages)
    .where(
      and(
        eq(projectWordpressPages.projectId, projectId),
        isNull(projectWordpressPages.details),
      ),
    );
  return rows.length;
}

async function listAllPages(projectId: string) {
  return db
    .select()
    .from(projectWordpressPages)
    .where(eq(projectWordpressPages.projectId, projectId))
    .orderBy(asc(projectWordpressPages.url));
}

async function getPageByUrl(projectId: string, url: string) {
  const rows = await db
    .select()
    .from(projectWordpressPages)
    .where(
      and(
        eq(projectWordpressPages.projectId, projectId),
        eq(projectWordpressPages.url, url),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

async function getPages(projectId: string, wpType: string, wpIds: number[]) {
  const found: (typeof projectWordpressPages.$inferSelect)[] = [];
  for (let i = 0; i < wpIds.length; i += 90) {
    const rows = await db
      .select()
      .from(projectWordpressPages)
      .where(
        and(
          eq(projectWordpressPages.projectId, projectId),
          eq(projectWordpressPages.wpType, wpType),
          inArray(projectWordpressPages.wpId, wpIds.slice(i, i + 90)),
        ),
      );
    found.push(...rows);
  }
  return found;
}

type PageRow = Omit<typeof projectWordpressPages.$inferInsert, "id">;

async function upsertPages(rows: PageRow[]) {
  // 11 bound values per row plus the id: 8 rows stay under D1's 100.
  for (let i = 0; i < rows.length; i += 8) {
    await db
      .insert(projectWordpressPages)
      .values(
        rows
          .slice(i, i + 8)
          .map((row) => ({ id: crypto.randomUUID(), ...row })),
      )
      .onConflictDoUpdate({
        target: [
          projectWordpressPages.projectId,
          projectWordpressPages.wpType,
          projectWordpressPages.wpId,
        ],
        set: {
          url: sqlExcluded("url"),
          title: sqlExcluded("title"),
          wordCount: sqlExcluded("word_count"),
          contentHash: sqlExcluded("content_hash"),
          metaTitle: sqlExcluded("meta_title"),
          metaDescription: sqlExcluded("meta_description"),
          details: sqlExcluded("details"),
          modifiedAt: sqlExcluded("modified_at"),
        },
      });
  }
}

async function markIndexNowSent(
  projectId: string,
  urls: string[],
  sentAt: string,
) {
  for (let i = 0; i < urls.length; i += 90) {
    await db
      .update(projectWordpressPages)
      .set({ indexnowSentAt: sentAt })
      .where(
        and(
          eq(projectWordpressPages.projectId, projectId),
          inArray(projectWordpressPages.url, urls.slice(i, i + 90)),
        ),
      );
  }
}

type ChangeRow = {
  projectId: string;
  changeDate: string;
  url: string;
  summary: string;
  externalId: string;
};

async function insertWordpressChanges(rows: ChangeRow[]) {
  // 8 bound values per row: 10 rows per statement.
  for (let i = 0; i < rows.length; i += 10) {
    await db
      .insert(projectChangeLog)
      .values(
        rows.slice(i, i + 10).map((row) => ({
          id: crypto.randomUUID(),
          category: "content" as const,
          createdBy: "wordpress" as const,
          ...row,
        })),
      )
      .onConflictDoNothing();
  }
}

export const WordpressRepository = {
  getSource,
  listSources,
  listSourcesWithUnread,
  listPageIds,
  saveSource,
  deleteSource,
  setSourceStatus,
  countPages,
  countPagesWithoutDetails,
  listAllPages,
  getPageByUrl,
  getPages,
  upsertPages,
  markIndexNowSent,
  insertWordpressChanges,
};

function sqlExcluded(column: string) {
  return sql.raw(`excluded."${column}"`);
}
