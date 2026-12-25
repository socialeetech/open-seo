import type { StoredTask } from "./types";

export type TaskTotals = {
  open: number;
  doing: number;
  /** Marked done by a person or an agent. */
  done: number;
  /** Closed because a re-check no longer found the problem. */
  autoVerified: number;
  potentialClicks: number;
  byCategory: Record<string, number>;
};

/** The counts shown at the top of the tasks screen and saved each day. */
export function totalsOf(tasks: readonly StoredTask[]): TaskTotals {
  const totals: TaskTotals = {
    open: 0,
    doing: 0,
    done: 0,
    autoVerified: 0,
    potentialClicks: 0,
    byCategory: {},
  };
  for (const task of tasks) {
    if (task.status === "dismissed") continue;
    if (task.status === "done") {
      if (task.autoResolved) totals.autoVerified += 1;
      else totals.done += 1;
      continue;
    }
    if (task.status === "doing") totals.doing += 1;
    else totals.open += 1;
    totals.potentialClicks += task.estClicks ?? 0;
    totals.byCategory[task.category] =
      (totals.byCategory[task.category] ?? 0) + 1;
  }
  return totals;
}
