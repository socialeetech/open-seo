import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatCount } from "@/client/features/search-performance/SearchPerformanceColumns";
import {
  METRICS,
  METRIC_LABEL,
  METRIC_SHORT,
  progressOf,
  type Metric,
  type TargetProgress,
} from "@/shared/growth/growth";
import { addGrowthTarget, removeGrowthTarget } from "@/serverFunctions/growth";
import { growthQuery } from "./growthQuery";
import { DashPanel } from "./parts";

const STATUS: Record<
  TargetProgress["status"],
  { text: string; color: string }
> = {
  reached: { text: "Reached", color: "#15803d" },
  on_track: { text: "On track", color: "#15803d" },
  behind: { text: "Behind", color: "#dc2626" },
  open: { text: "In progress", color: "var(--o-ink-2)" },
  no_data: { text: "No data yet", color: "var(--o-ink-2)" },
};

function Bar({ percent, color }: { percent: number; color: string }) {
  return (
    <div
      className="h-2.5 w-full overflow-hidden rounded bg-[var(--o-line)]"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
    >
      <div
        className="h-full rounded"
        style={{ width: `${percent}%`, background: color }}
      />
    </div>
  );
}

/** Goals the team sets, each drawn as how far along it is and what's left. */
export function TargetsPanel({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const query = useQuery(growthQuery(projectId));
  const [metric, setMetric] = useState<Metric>("organic_clicks");
  const [target, setTarget] = useState("");
  const [due, setDue] = useState("");
  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: growthQuery(projectId).queryKey,
    });
  const add = useMutation({
    mutationFn: () =>
      addGrowthTarget({
        data: {
          projectId,
          metric,
          target: Math.round(Number(target)),
          dueDate: due || null,
        },
      }),
    onSuccess: () => {
      setTarget("");
      setDue("");
      void refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => removeGrowthTarget({ data: { projectId, id } }),
    onSuccess: () => void refresh(),
  });
  const data = query.data;

  return (
    <DashPanel
      id="targets"
      wide
      title="Targets"
      meta="A monthly figure to reach, measured on the last 30 days"
    >
      {query.isError ? (
        <p className="o-dash-props-msg">Couldn't load the targets.</p>
      ) : !data ? (
        <p className="o-dash-props-msg">Loading…</p>
      ) : (
        <>
          {data.targets.length === 0 ? (
            <p className="o-dash-props-msg">
              No targets yet. Set one below, for example 10,000 organic clicks a
              month by the end of March.
            </p>
          ) : (
            <ul className="grid gap-4">
              {data.targets.map((t) => {
                const p = progressOf(
                  {
                    metric: t.metric,
                    target: t.target,
                    startValue: t.startValue,
                    createdOn: t.createdOn,
                    dueDate: t.dueDate,
                  },
                  data.series[t.metric],
                  data.today,
                );
                const status = STATUS[p.status];
                return (
                  <li key={t.id} className="grid gap-1.5">
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[13px]">
                      <span className="font-medium">
                        {METRIC_SHORT[t.metric]}
                      </span>
                      <span>
                        {p.current === null ? "-" : formatCount(p.current)} of{" "}
                        {formatCount(t.target)} a month
                      </span>
                      <span style={{ color: status.color }}>{status.text}</span>
                      <span className="o-grow" />
                      <button
                        type="button"
                        className="o-link"
                        disabled={remove.isPending}
                        onClick={() => remove.mutate(t.id)}
                      >
                        Remove
                      </button>
                    </div>
                    <Bar
                      percent={p.percent}
                      color={
                        status.color === "var(--o-ink-2)"
                          ? "var(--o-dash-c1)"
                          : status.color
                      }
                    />
                    <div className="flex flex-wrap gap-x-3 text-[12px] text-[var(--o-ink-2)]">
                      <span>{p.percent}% done</span>
                      <span>
                        {p.reached
                          ? "Target met"
                          : `${formatCount(p.left)} to go`}
                      </span>
                      {t.startValue !== null ? (
                        <span>Started at {formatCount(t.startValue)}</span>
                      ) : null}
                      {p.daysLeft !== null ? (
                        <span>
                          {p.daysLeft > 0
                            ? `${p.daysLeft} days left (by ${t.dueDate})`
                            : `Due date ${t.dueDate} has passed`}
                        </span>
                      ) : null}
                      {p.expectedNow !== null && !p.reached ? (
                        <span>
                          Should be at {formatCount(p.expectedNow)} by now
                        </span>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="o-dash-props-add">
            <select
              aria-label="Metric"
              value={metric}
              onChange={(e) => {
                const next = METRICS.find((m) => m === e.target.value);
                if (next) setMetric(next);
              }}
            >
              {METRICS.map((m) => (
                <option key={m} value={m}>
                  {METRIC_LABEL[m]}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              aria-label="Target per month"
              placeholder="Target a month"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />
            <input
              type="date"
              aria-label="Reach it by (optional)"
              value={due}
              onChange={(e) => setDue(e.target.value)}
            />
            <button
              type="button"
              disabled={add.isPending || !(Number(target) >= 1)}
              onClick={() => add.mutate()}
            >
              {add.isPending ? "Saving..." : "Add target"}
            </button>
          </div>
          {add.isError ? (
            <p className="o-dash-props-msg">
              Couldn't save. A date has to be in the future.
            </p>
          ) : null}
        </>
      )}
    </DashPanel>
  );
}
