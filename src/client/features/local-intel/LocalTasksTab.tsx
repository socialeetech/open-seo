import { useState } from "react";
import { TaskCard } from "@/client/features/seo-lab/TaskCard";
import { localImpact } from "@/shared/local-intel/impact";
import { totalsOf } from "@/shared/seo-tasks/summary";
import type { StoredTask } from "@/shared/seo-tasks/types";
import type { LocalIntelState } from "./useLocalIntel";
import { Stat } from "./parts";

type Filter = "live" | "done" | "dismissed";
const LABEL: Record<Filter, string> = {
  live: "To do",
  done: "Done",
  dismissed: "Dismissed",
};
const FILTERS: Filter[] = ["live", "done", "dismissed"];

function inFilter(task: StoredTask, filter: Filter) {
  if (filter === "live")
    return task.status === "open" || task.status === "doing";
  return task.status === filter;
}

/** What to change for this location, kept between visits. */
export function LocalTasksTab({ state }: { state: LocalIntelState }) {
  const [filter, setFilter] = useState<Filter>("live");
  const { tasks, analysis, setStatus } = state;
  const totals = totalsOf(tasks);
  const shown = tasks.filter((t) => inFilter(t, filter));
  const now = new Date();
  return (
    <div className="grid gap-4">
      <dl className="o-metrics">
        <Stat label="To do" value={String(totals.open + totals.doing)} />
        <Stat label="In progress" value={String(totals.doing)} />
        <Stat
          label="Done"
          value={String(totals.done)}
          hint="Marked done by someone"
        />
        <Stat
          label="Gone on re-check"
          value={String(totals.autoVerified)}
          hint="Closed because a re-check no longer found the problem"
        />
      </dl>
      <div role="tablist" className="flex gap-1.5">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={filter === f}
            className={`o-btn o-sm ${filter === f ? "o-btn-primary" : "o-btn-secondary"}`}
            onClick={() => setFilter(f)}
          >
            {LABEL[f]}
          </button>
        ))}
      </div>
      {state.sync.isError ? (
        <p className="o-status-error">
          Couldn't save the tasks. Reload to try again.
        </p>
      ) : null}
      {setStatus.isError ? (
        <p className="o-status-error">Couldn't update that task. Try again.</p>
      ) : null}
      {state.tasksLoading ? (
        <p className="o-hint">Loading tasks...</p>
      ) : shown.length === 0 ? (
        <p className="o-hint">
          {filter === "live"
            ? "Nothing left to do for this location. The list updates on its own after each check."
            : `No ${LABEL[filter].toLowerCase()} tasks yet.`}
        </p>
      ) : (
        <ul className="divide-y divide-[var(--o-line)]">
          {shown.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              impact={null}
              localImpact={
                task.status === "done" &&
                task.baseline?.local &&
                task.doneAt &&
                analysis
                  ? localImpact({
                      baseline: task.baseline.local,
                      doneAt: task.doneAt,
                      diagnoses: analysis.diagnoses,
                      trend: analysis.trend,
                      now,
                    })
                  : null
              }
              busy={setStatus.isPending}
              teamwork={state.teamwork}
              onStatus={(status) => setStatus.mutate({ id: task.id, status })}
            />
          ))}
        </ul>
      )}
      <p className="o-hint">
        Marking a task done remembers the map score that day. Two weeks later,
        and after a new check, this shows what moved. If a problem is gone when
        the list re-checks, the task closes itself. Tasks from the map only
        reopen after a newer scan still shows the problem.
      </p>
    </div>
  );
}
