import { and, asc, eq, gte, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { executeInBatches } from "@/db/runBatch";
import {
  croClarityDays,
  croRivalPages,
  croSettings,
  projects,
} from "@/db/schema";

type SettingsPatch = Partial<
  Omit<typeof croSettings.$inferInsert, "projectId">
>;

async function getDomain(projectId: string): Promise<string | null> {
  const [row] = await db
    .select({ domain: projects.domain })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);
  return (
    row?.domain
      ?.replace(/^https?:\/\//, "")
      .replace(/^www\./, "")
      .replace(/\/.*$/, "") || null
  );
}

async function getSettings(projectId: string) {
  const [row] = await db
    .select()
    .from(croSettings)
    .where(eq(croSettings.projectId, projectId))
    .limit(1);
  return row ?? null;
}

async function saveSettings(projectId: string, patch: SettingsPatch) {
  await db
    .insert(croSettings)
    .values({ projectId, ...patch })
    .onConflictDoUpdate({ target: croSettings.projectId, set: patch });
}

/** The next project whose Clarity numbers weren't read today. */
async function nextClarityDue(today: string) {
  const [row] = await db
    .select({
      projectId: croSettings.projectId,
      token: croSettings.clarityToken,
      syncedDay: croSettings.claritySyncedDay,
    })
    .from(croSettings)
    .innerJoin(projects, eq(projects.id, croSettings.projectId))
    .where(
      and(
        isNotNull(croSettings.clarityToken),
        isNull(projects.archivedAt),
        or(
          isNull(croSettings.claritySyncedDay),
          lt(croSettings.claritySyncedDay, today),
        ),
      ),
    )
    .orderBy(asc(croSettings.claritySyncedDay))
    .limit(1);
  return row ?? null;
}

type ClarityDay = typeof croClarityDays.$inferInsert;

async function saveClarityDay(
  projectId: string,
  day: string,
  rows: ClarityDay[],
) {
  await db
    .delete(croClarityDays)
    .where(
      and(eq(croClarityDays.projectId, projectId), eq(croClarityDays.day, day)),
    );
  await executeInBatches(rows, (tx, row) =>
    tx.insert(croClarityDays).values(row),
  );
}

/** Totals per page since a day, busiest first. */
async function clarityPages(projectId: string, since: string, page?: string) {
  const sessions = sql<number>`sum(${croClarityDays.sessions})`;
  return db
    .select({
      page: croClarityDays.page,
      sessions,
      dead: sql<number>`sum(${croClarityDays.dead})`,
      rage: sql<number>`sum(${croClarityDays.rage})`,
      quickBack: sql<number>`sum(${croClarityDays.quickBack})`,
      scriptError: sql<number>`sum(${croClarityDays.scriptError})`,
      scrollWeight: sql<
        number | null
      >`sum(${croClarityDays.scrollDepth} * ${croClarityDays.sessions})`,
    })
    .from(croClarityDays)
    .where(
      and(
        eq(croClarityDays.projectId, projectId),
        gte(croClarityDays.day, since),
        page === undefined ? undefined : eq(croClarityDays.page, page),
      ),
    )
    .groupBy(croClarityDays.page)
    .orderBy(sql`sum(${croClarityDays.sessions}) desc`)
    .limit(50);
}

async function listRivals(projectId: string, ownPage: string) {
  return db
    .select()
    .from(croRivalPages)
    .where(
      and(
        eq(croRivalPages.projectId, projectId),
        eq(croRivalPages.ownPage, ownPage),
      ),
    )
    .orderBy(asc(croRivalPages.url));
}

async function saveRival(row: typeof croRivalPages.$inferInsert) {
  await db
    .insert(croRivalPages)
    .values(row)
    .onConflictDoUpdate({
      target: [
        croRivalPages.projectId,
        croRivalPages.ownPage,
        croRivalPages.url,
      ],
      // A failed read keeps the last good one.
      set: {
        ...(row.offer ? { offer: row.offer } : {}),
        error: row.error ?? null,
        readAt: row.readAt,
      },
    });
}

async function removeRival(projectId: string, id: string) {
  await db
    .delete(croRivalPages)
    .where(
      and(eq(croRivalPages.projectId, projectId), eq(croRivalPages.id, id)),
    );
}

export const CroRepository = {
  getDomain,
  getSettings,
  saveSettings,
  nextClarityDue,
  saveClarityDay,
  clarityPages,
  listRivals,
  saveRival,
  removeRival,
};
