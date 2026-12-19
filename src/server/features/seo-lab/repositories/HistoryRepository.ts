import { and, between, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { DB_BATCH_SIZE, runBatch } from "@/db/runBatch";
import {
  ga4Connections,
  ga4HistoryPages,
  gscConnections,
  gscHistoryPages,
  gscHistoryQueries,
  historySyncState,
} from "@/db/schema";

// Daily Search Console and Analytics numbers per page, kept so readings never
// depend on what Google still serves. Rows are written in chunks that stay
// inside D1's cap on bound parameters per statement.

export type HistorySource = "gsc" | "ga4";

export type GscDayRow = {
  day: string;
  key: string; // page key or query text
  clicks: number;
  impressions: number;
  position: number;
};

export type Ga4DayRow = {
  day: string;
  page: string;
  sessions: number;
  engagedSessions: number;
  keyEvents: number;
  engagementSeconds: number;
};

const GSC_ROWS_PER_STATEMENT = 14; // 6 columns
const GA4_ROWS_PER_STATEMENT = 12; // 7 columns
const KEY_CHUNK = 80;

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size)
    out.push(items.slice(i, i + size));
  return out;
}

async function writeInGroups(
  statements: Array<
    (tx: Parameters<Parameters<typeof runBatch>[0]>[0]) => Promise<unknown>
  >,
) {
  for (const group of chunk(statements, DB_BATCH_SIZE)) {
    await runBatch((tx) => group.map((make) => make(tx)));
  }
}

async function upsertGscPages(projectId: string, rows: GscDayRow[]) {
  await writeInGroups(
    chunk(rows, GSC_ROWS_PER_STATEMENT).map(
      (part) => (tx) =>
        tx
          .insert(gscHistoryPages)
          .values(
            part.map((r) => ({
              projectId,
              day: r.day,
              page: r.key,
              clicks: r.clicks,
              impressions: r.impressions,
              position: r.position,
            })),
          )
          .onConflictDoUpdate({
            target: [
              gscHistoryPages.projectId,
              gscHistoryPages.day,
              gscHistoryPages.page,
            ],
            set: {
              clicks: sql`excluded.clicks`,
              impressions: sql`excluded.impressions`,
              position: sql`excluded.position`,
            },
          }),
    ),
  );
}

async function upsertGscQueries(projectId: string, rows: GscDayRow[]) {
  await writeInGroups(
    chunk(rows, GSC_ROWS_PER_STATEMENT).map(
      (part) => (tx) =>
        tx
          .insert(gscHistoryQueries)
          .values(
            part.map((r) => ({
              projectId,
              day: r.day,
              query: r.key,
              clicks: r.clicks,
              impressions: r.impressions,
              position: r.position,
            })),
          )
          .onConflictDoUpdate({
            target: [
              gscHistoryQueries.projectId,
              gscHistoryQueries.day,
              gscHistoryQueries.query,
            ],
            set: {
              clicks: sql`excluded.clicks`,
              impressions: sql`excluded.impressions`,
              position: sql`excluded.position`,
            },
          }),
    ),
  );
}

async function upsertGa4Pages(projectId: string, rows: Ga4DayRow[]) {
  await writeInGroups(
    chunk(rows, GA4_ROWS_PER_STATEMENT).map(
      (part) => (tx) =>
        tx
          .insert(ga4HistoryPages)
          .values(part.map((r) => ({ projectId, ...r })))
          .onConflictDoUpdate({
            target: [
              ga4HistoryPages.projectId,
              ga4HistoryPages.day,
              ga4HistoryPages.page,
            ],
            set: {
              sessions: sql`excluded.sessions`,
              engagedSessions: sql`excluded.engaged_sessions`,
              keyEvents: sql`excluded.key_events`,
              engagementSeconds: sql`excluded.engagement_seconds`,
            },
          }),
    ),
  );
}

async function gscPageDays(
  projectId: string,
  keys: string[],
  from: string,
  to: string,
) {
  const out: Array<typeof gscHistoryPages.$inferSelect> = [];
  for (const part of chunk(keys, KEY_CHUNK)) {
    out.push(
      ...(await db
        .select()
        .from(gscHistoryPages)
        .where(
          and(
            eq(gscHistoryPages.projectId, projectId),
            inArray(gscHistoryPages.page, part),
            between(gscHistoryPages.day, from, to),
          ),
        )),
    );
  }
  return out;
}

async function ga4PageDays(
  projectId: string,
  keys: string[],
  from: string,
  to: string,
) {
  const out: Array<typeof ga4HistoryPages.$inferSelect> = [];
  for (const part of chunk(keys, KEY_CHUNK)) {
    out.push(
      ...(await db
        .select()
        .from(ga4HistoryPages)
        .where(
          and(
            eq(ga4HistoryPages.projectId, projectId),
            inArray(ga4HistoryPages.page, part),
            between(ga4HistoryPages.day, from, to),
          ),
        )),
    );
  }
  return out;
}

/** Totals per page over a range, for picking controls and finding where a test
 *  would pay off. */
async function gscPageTotals(projectId: string, from: string, to: string) {
  return db
    .select({
      page: gscHistoryPages.page,
      clicks: sql<number>`sum(${gscHistoryPages.clicks})`,
      impressions: sql<number>`sum(${gscHistoryPages.impressions})`,
      positionWeight: sql<number>`sum(${gscHistoryPages.position} * ${gscHistoryPages.impressions})`,
    })
    .from(gscHistoryPages)
    .where(
      and(
        eq(gscHistoryPages.projectId, projectId),
        between(gscHistoryPages.day, from, to),
      ),
    )
    .groupBy(gscHistoryPages.page);
}

async function ga4PageTotals(projectId: string, from: string, to: string) {
  return db
    .select({
      page: ga4HistoryPages.page,
      sessions: sql<number>`sum(${ga4HistoryPages.sessions})`,
      engaged: sql<number>`sum(${ga4HistoryPages.engagedSessions})`,
      keyEvents: sql<number>`sum(${ga4HistoryPages.keyEvents})`,
      seconds: sql<number>`sum(${ga4HistoryPages.engagementSeconds})`,
    })
    .from(ga4HistoryPages)
    .where(
      and(
        eq(ga4HistoryPages.projectId, projectId),
        between(ga4HistoryPages.day, from, to),
      ),
    )
    .groupBy(ga4HistoryPages.page);
}

async function getState(projectId: string, source: HistorySource) {
  const rows = await db
    .select()
    .from(historySyncState)
    .where(
      and(
        eq(historySyncState.projectId, projectId),
        eq(historySyncState.source, source),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

async function saveState(input: {
  projectId: string;
  source: HistorySource;
  oldestDay: string | null;
  newestDay: string | null;
  lastError: string | null;
}) {
  const values = { ...input, lastRunAt: new Date().toISOString() };
  await db
    .insert(historySyncState)
    .values(values)
    .onConflictDoUpdate({
      target: [historySyncState.projectId, historySyncState.source],
      set: {
        oldestDay: values.oldestDay,
        newestDay: values.newestDay,
        lastError: values.lastError,
        lastRunAt: values.lastRunAt,
      },
    });
}

/** Every project that has a source connected, with where its fill has got to. */
async function listWork() {
  const [gsc, ga4, states] = await Promise.all([
    db.select({ projectId: gscConnections.projectId }).from(gscConnections),
    db.select({ projectId: ga4Connections.projectId }).from(ga4Connections),
    db.select().from(historySyncState),
  ]);
  const pairs = [
    ...gsc.map((r) => ({ projectId: r.projectId, source: "gsc" as const })),
    ...ga4.map((r) => ({ projectId: r.projectId, source: "ga4" as const })),
  ];
  return pairs.map((pair) => ({
    ...pair,
    state:
      states.find(
        (s) => s.projectId === pair.projectId && s.source === pair.source,
      ) ?? null,
  }));
}

export const HistoryRepository = {
  upsertGscPages,
  upsertGscQueries,
  upsertGa4Pages,
  gscPageDays,
  ga4PageDays,
  gscPageTotals,
  ga4PageTotals,
  getState,
  saveState,
  listWork,
};
