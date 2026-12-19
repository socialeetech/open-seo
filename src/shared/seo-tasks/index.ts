import { buildContext, type TaskContext } from "./context";
import { contentTasks } from "./content";
import { linkTasks } from "./links";
import { onpageTasks } from "./onpage";
import { playbookTasks } from "./playbook";
import { revampTasks } from "./playbookRevamp";
import { signalTasks } from "./playbookSignals";
import { trustTasks } from "./playbookTrust";
import { technicalTasks } from "./technical";
import type { TaskDraft, TaskSource } from "./types";

const MAX_PER_CATEGORY = 40;

/** Every finding, best first, kept to a size a team can actually work.
 *  `detectedKeys` lists all of them, including those cut for size, so a task
 *  is only called fixed when its problem is really gone. */
export function generateTasks(ctx: TaskContext): {
  drafts: TaskDraft[];
  detectedKeys: string[];
} {
  const all = [
    ...linkTasks(ctx),
    ...contentTasks(ctx),
    ...onpageTasks(ctx),
    ...technicalTasks(ctx),
    ...playbookTasks(ctx),
    ...signalTasks(ctx),
    ...revampTasks(ctx),
    ...trustTasks(ctx),
  ];
  // The audit also lists what the page read lists. Keep one of each key.
  const byKey = new Map<string, TaskDraft>();
  for (const draft of all) {
    const seen = byKey.get(draft.key);
    if (!seen || draft.priority > seen.priority) byKey.set(draft.key, draft);
  }
  const kept: TaskDraft[] = [];
  for (const category of [
    "links",
    "content",
    "onpage",
    "technical",
    "local",
  ] as const) {
    const mine = [...byKey.values()].filter((d) => d.category === category);
    mine.sort((a, b) => b.priority - a.priority);
    kept.push(...mine.slice(0, MAX_PER_CATEGORY));
  }
  return {
    drafts: kept,
    // A group task lists the pages it covers, so a page's own older task is
    // retired when the group takes it over. That keeps one page from piling
    // up a new task each time its views nudge it in and out of the top five.
    detectedKeys: [...byKey.keys()],
  };
}

/** Which sources were read in full this time. Only these may close a task. */
export function completeSources(input: {
  hasGsc: boolean;
  hasSite: boolean;
  hasAudit: boolean;
  hasGa4?: boolean;
}): TaskSource[] {
  const out: TaskSource[] = [];
  if (input.hasGsc) out.push("gsc");
  if (input.hasSite) out.push("site");
  if (input.hasAudit) out.push("audit");
  if (input.hasGa4) out.push("ga4");
  return out;
}

export { buildContext };
export type { TaskContext };
