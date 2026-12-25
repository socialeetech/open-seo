import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { seoTasks } from "@/db/schema";

// An agent's request to spend money is a row in the action plan, so it waits in
// the same list as every other approval.

async function get(projectId: string, key: string) {
  const [row] = await db
    .select({
      approval: seoTasks.approval,
      status: seoTasks.status,
      doneAt: seoTasks.doneAt,
      updatedAt: seoTasks.updatedAt,
    })
    .from(seoTasks)
    .where(and(eq(seoTasks.projectId, projectId), eq(seoTasks.key, key)))
    .limit(1);
  return row ?? null;
}

async function ask(input: {
  projectId: string;
  key: string;
  title: string;
  proposal: string;
}) {
  const now = new Date().toISOString();
  const asking = {
    title: input.title,
    proposal: input.proposal,
    approval: "requested" as const,
    status: "open" as const,
    autoResolved: 0,
    doneAt: null,
    updatedAt: now,
    lastSeenAt: now,
  };
  await db
    .insert(seoTasks)
    .values({
      id: crypto.randomUUID(),
      projectId: input.projectId,
      key: input.key,
      category: "technical",
      type: "paid_lookup",
      source: "agent",
      detail: "An agent needs paid data and is waiting for your answer.",
      steps: "[]",
      evidence: "[]",
      expect: "",
      priority: 50,
      createdAt: now,
      ...asking,
    })
    .onConflictDoUpdate({
      target: [seoTasks.projectId, seoTasks.key],
      set: asking,
    });
}

/** The approved call has gone ahead, so the request leaves the open list. */
async function markUsed(projectId: string, key: string) {
  const now = new Date().toISOString();
  await db
    .update(seoTasks)
    .set({ status: "done", autoResolved: 1, doneAt: now })
    .where(
      and(
        eq(seoTasks.projectId, projectId),
        eq(seoTasks.key, key),
        eq(seoTasks.approval, "approved"),
      ),
    );
}

export const PaidApprovalRepository = { get, ask, markUsed };
