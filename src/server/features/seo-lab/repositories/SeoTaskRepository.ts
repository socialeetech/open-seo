import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { executeInBatches } from "@/db/runBatch";
import { seoTaskSnapshots, seoTasks } from "@/db/schema";
import type { ExistingTask, SyncPlan } from "@/shared/seo-tasks/sync";
import type {
  StoredTask,
  TaskBaseline,
  TaskDraft,
  TaskStatus,
} from "@/shared/seo-tasks/types";

const lines = z.array(z.string());
const baselineSchema = z.object({
  clicks: z.number(),
  impressions: z.number(),
  position: z.number(),
  start: z.string(),
  end: z.string(),
  local: z
    .object({
      trackerId: z.string(),
      keyword: z.string().nullable(),
      score: z.number(),
      top3Share: z.number(),
      at: z.string(),
    })
    .optional(),
});

function parseLines(raw: string): string[] {
  try {
    const parsed = lines.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

function parseBaseline(raw: string | null): TaskBaseline | null {
  if (!raw) return null;
  try {
    const parsed = baselineSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function toStored(row: typeof seoTasks.$inferSelect): StoredTask {
  return {
    id: row.id,
    key: row.key,
    category: row.category,
    type: row.type,
    source: row.source,
    title: row.title,
    detail: row.detail,
    steps: parseLines(row.steps),
    evidence: parseLines(row.evidence),
    expect: row.expect,
    url: row.url,
    query: row.query,
    priority: row.priority,
    estClicks: row.estClicks,
    status: row.status,
    autoResolved: row.autoResolved === 1,
    baseline: parseBaseline(row.baseline),
    createdAt: row.createdAt,
    doneAt: row.doneAt,
  };
}

async function list(projectId: string): Promise<StoredTask[]> {
  const rows = await db
    .select()
    .from(seoTasks)
    .where(eq(seoTasks.projectId, projectId))
    .orderBy(desc(seoTasks.priority), asc(seoTasks.title))
    .limit(1_000);
  return rows.map(toStored);
}

async function listExisting(projectId: string): Promise<ExistingTask[]> {
  return db
    .select({
      id: seoTasks.id,
      key: seoTasks.key,
      status: seoTasks.status,
      doneAt: seoTasks.doneAt,
      source: seoTasks.source,
    })
    .from(seoTasks)
    .where(eq(seoTasks.projectId, projectId))
    .limit(2_000);
}

function fieldsOf(draft: TaskDraft) {
  return {
    category: draft.category,
    type: draft.type,
    source: draft.source,
    title: draft.title,
    detail: draft.detail,
    steps: JSON.stringify(draft.steps),
    evidence: JSON.stringify(draft.evidence),
    expect: draft.expect,
    url: draft.url,
    query: draft.query,
    priority: Math.round(draft.priority),
    estClicks: draft.estClicks === null ? null : Math.round(draft.estClicks),
  };
}

async function applyPlan(projectId: string, plan: SyncPlan, nowIso: string) {
  await executeInBatches(plan.insert, (tx, draft) =>
    tx
      .insert(seoTasks)
      .values({
        id: crypto.randomUUID(),
        projectId,
        key: draft.key,
        ...fieldsOf(draft),
        createdAt: nowIso,
        updatedAt: nowIso,
        lastSeenAt: nowIso,
      })
      .onConflictDoNothing(),
  );
  await executeInBatches(plan.refresh, (tx, item) =>
    tx
      .update(seoTasks)
      .set({
        ...fieldsOf(item.draft),
        updatedAt: nowIso,
        lastSeenAt: nowIso,
        ...(item.reopen
          ? {
              status: "open" as const,
              autoResolved: 0,
              doneAt: null,
              baseline: null,
            }
          : {}),
      })
      .where(and(eq(seoTasks.projectId, projectId), eq(seoTasks.id, item.id))),
  );
  for (let i = 0; i < plan.resolve.length; i += 90) {
    await db
      .update(seoTasks)
      .set({
        status: "done",
        autoResolved: 1,
        doneAt: nowIso,
        updatedAt: nowIso,
      })
      .where(
        and(
          eq(seoTasks.projectId, projectId),
          inArray(seoTasks.id, plan.resolve.slice(i, i + 90)),
        ),
      );
  }
}

async function getOne(projectId: string, id: string) {
  const [row] = await db
    .select()
    .from(seoTasks)
    .where(and(eq(seoTasks.projectId, projectId), eq(seoTasks.id, id)))
    .limit(1);
  return row ? toStored(row) : null;
}

async function updateStatus(input: {
  projectId: string;
  id: string;
  status: TaskStatus;
  baseline: TaskBaseline | null;
  nowIso: string;
}): Promise<StoredTask | null> {
  const finished = input.status === "done";
  await db
    .update(seoTasks)
    .set({
      status: input.status,
      autoResolved: 0,
      doneAt: finished ? input.nowIso : null,
      baseline:
        finished && input.baseline ? JSON.stringify(input.baseline) : null,
      updatedAt: input.nowIso,
    })
    .where(
      and(eq(seoTasks.projectId, input.projectId), eq(seoTasks.id, input.id)),
    );
  const [row] = await db
    .select()
    .from(seoTasks)
    .where(
      and(eq(seoTasks.projectId, input.projectId), eq(seoTasks.id, input.id)),
    )
    .limit(1);
  return row ? toStored(row) : null;
}

async function insertManual(input: {
  projectId: string;
  title: string;
  detail: string;
  steps: string[];
  category: StoredTask["category"];
  url: string | null;
  priority: number;
  nowIso: string;
}): Promise<StoredTask | null> {
  const id = crypto.randomUUID();
  await db.insert(seoTasks).values({
    id,
    projectId: input.projectId,
    key: `manual:${id}`,
    category: input.category,
    type: "manual",
    source: "manual",
    title: input.title,
    detail: input.detail,
    steps: JSON.stringify(input.steps),
    evidence: "[]",
    expect: "",
    url: input.url,
    query: null,
    priority: input.priority,
    estClicks: null,
    status: "open",
    autoResolved: 0,
    createdAt: input.nowIso,
    updatedAt: input.nowIso,
    lastSeenAt: input.nowIso,
  });
  return getOne(input.projectId, id);
}

/** Only tasks the team added can be deleted; generated ones are dismissed. */
async function removeManual(projectId: string, id: string) {
  await db
    .delete(seoTasks)
    .where(
      and(
        eq(seoTasks.projectId, projectId),
        eq(seoTasks.id, id),
        eq(seoTasks.source, "manual"),
      ),
    );
}

type SnapshotInput = {
  open: number;
  doing: number;
  done: number;
  potentialClicks: number;
  byCategory: Record<string, number>;
  gscClicks: number | null;
  gscImpressions: number | null;
  gscPosition: number | null;
};

async function saveSnapshot(projectId: string, day: string, s: SnapshotInput) {
  const values = {
    projectId,
    day,
    open: s.open,
    doing: s.doing,
    done: s.done,
    potentialClicks: s.potentialClicks,
    byCategory: JSON.stringify(s.byCategory),
    gscClicks: s.gscClicks,
    gscImpressions: s.gscImpressions,
    gscPosition: s.gscPosition === null ? null : String(s.gscPosition),
  };
  await db
    .insert(seoTaskSnapshots)
    .values(values)
    .onConflictDoUpdate({
      target: [seoTaskSnapshots.projectId, seoTaskSnapshots.day],
      set: values,
    });
}

const byCategorySchema = z.record(z.string(), z.number());

function parseCategories(raw: string): Record<string, number> {
  try {
    const parsed = byCategorySchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : {};
  } catch {
    return {};
  }
}

async function listSnapshots(projectId: string) {
  const rows = await db
    .select()
    .from(seoTaskSnapshots)
    .where(eq(seoTaskSnapshots.projectId, projectId))
    .orderBy(desc(seoTaskSnapshots.day))
    .limit(180);
  const ordered = rows.map((row) => ({
    day: row.day,
    open: row.open,
    doing: row.doing,
    done: row.done,
    potentialClicks: row.potentialClicks,
    byCategory: parseCategories(row.byCategory),
    gscClicks: row.gscClicks,
    gscImpressions: row.gscImpressions,
    gscPosition: row.gscPosition === null ? null : Number(row.gscPosition),
  }));
  // The newest 180 came back newest first; charts read oldest first.
  ordered.reverse();
  return ordered;
}

export const SeoTaskRepository = {
  list,
  listExisting,
  applyPlan,
  getOne,
  updateStatus,
  insertManual,
  removeManual,
  saveSnapshot,
  listSnapshots,
};
