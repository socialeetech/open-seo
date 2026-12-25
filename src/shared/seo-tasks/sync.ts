import type { TaskDraft, TaskSource, TaskStatus } from "./types";

export type ExistingTask = {
  id: string;
  key: string;
  status: TaskStatus;
  doneAt: string | null;
  source: TaskSource;
  autoResolved: boolean;
};

export type SyncPlan = {
  insert: TaskDraft[];
  refresh: Array<{ id: string; draft: TaskDraft; reopen: boolean }>;
  resolve: string[];
  /** Suggestions that no longer hold. Nobody did the work, so they are not
   *  "done": they leave the list as dismissed by the re-check. */
  withdraw: string[];
};

const REOPEN_AFTER_DAYS = 3;
const DAY = 86_400_000;

/**
 * Decide what to write, given what's saved and what was just found.
 *
 * - A new problem becomes a task.
 * - A task that's open or in progress is refreshed with the latest wording.
 * - A task marked done that's still found three days later is reopened, since
 *   the fix evidently didn't take.
 * - A task a person dismissed is left alone. One the re-check withdrew comes
 *   back if it is found again.
 * - An open suggestion the rules no longer stand behind is withdrawn.
 * - An open task whose problem has gone is closed as fixed, but only if its
 *   source was read in full this time. A failed Search Console read must never
 *   look like a fix.
 */
export function planSync(input: {
  existing: ExistingTask[];
  drafts: TaskDraft[];
  detectedKeys: ReadonlySet<string>;
  completeSources: ReadonlySet<TaskSource>;
  withdrawnKeys?: ReadonlySet<string>;
  now: Date;
  /** Lets a caller hold back a reopen, say until fresh data has come in. */
  canReopen?: (task: ExistingTask) => boolean;
}): SyncPlan {
  const byKey = new Map(input.existing.map((e) => [e.key, e]));
  const reopenBefore = input.now.getTime() - REOPEN_AFTER_DAYS * DAY;
  const plan: SyncPlan = { insert: [], refresh: [], resolve: [], withdraw: [] };
  for (const draft of input.drafts) {
    const seen = byKey.get(draft.key);
    if (!seen) {
      plan.insert.push(draft);
    } else if (seen.status === "open" || seen.status === "doing") {
      plan.refresh.push({ id: seen.id, draft, reopen: false });
    } else if (
      seen.status === "done" &&
      seen.doneAt !== null &&
      new Date(seen.doneAt).getTime() < reopenBefore &&
      (input.canReopen?.(seen) ?? true)
    ) {
      plan.refresh.push({ id: seen.id, draft, reopen: true });
    } else if (seen.status === "dismissed" && seen.autoResolved) {
      plan.refresh.push({ id: seen.id, draft, reopen: true });
    }
  }
  for (const task of input.existing) {
    const live = task.status === "open" || task.status === "doing";
    if (live && input.withdrawnKeys?.has(task.key)) {
      plan.withdraw.push(task.id);
    } else if (
      live &&
      input.completeSources.has(task.source) &&
      !input.detectedKeys.has(task.key)
    ) {
      plan.resolve.push(task.id);
    }
  }
  return plan;
}
