import { useMemo, useState } from "react";
import { ArrowsClockwiseIcon, PlusIcon } from "@phosphor-icons/react";
import { impactOf, measure } from "@/shared/seo-tasks/impact";
import {
  EFFORT_LABEL,
  effortOf,
  startHere,
} from "@/shared/seo-tasks/startHere";
import { totalsOf } from "@/shared/seo-tasks/summary";
import {
  CATEGORIES,
  CATEGORY_LABEL,
  type StoredTask,
  type TaskCategory,
  type TaskStatus,
} from "@/shared/seo-tasks/types";
import { AddTaskForm } from "./AddTaskForm";
import { Proposal } from "./Proposal";
import { TaskCard } from "./TaskCard";
import type { useRankTasks } from "./useRankTasks";

type Filter = "live" | "done" | "dismissed";
type Rank = ReturnType<typeof useRankTasks>;

const FILTER_LABEL: Record<Filter, string> = {
  live: "To do",
  done: "Done",
  dismissed: "Dismissed",
};

const FILTERS: Filter[] = ["live", "done", "dismissed"];

const CATEGORY_HELP: Record<TaskCategory, string> = {
  links:
    "Which pages need more links in, and which pages should carry them. Fix these first: they're cheap and they move rank on pages you already have.",
  content:
    "Pages to write, answers to add and pages to refresh, from searches with no good page and pages losing clicks.",
  onpage:
    "Titles, descriptions, headings and images, plus snippets worth rewriting. Each one changes what searchers see.",
  technical:
    "What stops crawlers or slows pages: broken links, redirects, speed, robots.txt, sitemap and markup.",
  local:
    "Map rankings, Business Profile, reviews and local citations, from the Local SEO checks. Open Local Intelligence to see the map behind each one.",
};

function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="o-metric" title={hint}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function inFilter(task: StoredTask, filter: Filter) {
  if (filter === "live")
    return task.status === "open" || task.status === "doing";
  return task.status === filter;
}

type Props = {
  rank: Rank;
  rows: Parameters<typeof measure>[0];
  range: { start: string; end: string };
  hasGsc: boolean;
};

/** The tracked worklist: what's left to fix, by kind, and what the fixes did. */
export function TasksTab({ rank, rows, range, hasGsc }: Props) {
  const [category, setCategory] = useState<TaskCategory>("links");
  const [filter, setFilter] = useState<Filter>("live");
  const [adding, setAdding] = useState(false);
  const tasks = useMemo(
    () => rank.stored.data?.tasks ?? [],
    [rank.stored.data],
  );
  const moneyPages = rank.stored.data?.moneyPages;
  const waiting = tasks.filter(
    (t) =>
      t.approval === "requested" &&
      (t.status === "open" || t.status === "doing"),
  );
  const totals = totalsOf(tasks);
  const shown = tasks.filter(
    (t) => t.category === category && inFilter(t, filter),
  );
  const today = new Date();
  const first = useMemo(
    () => startHere(tasks, moneyPages),
    [tasks, moneyPages],
  );
  const setStatus = (task: StoredTask, status: TaskStatus) =>
    rank.setStatus.mutate({
      id: task.id,
      status,
      // Local tasks are judged on the map, and the server takes that baseline.
      baseline:
        status === "done" && task.category !== "local"
          ? rank.baselineFor(task.url, task.query)
          : null,
    });
  const inputs = rank.inputs.data;

  return (
    <div className="grid gap-4">
      <dl className="o-metrics">
        <Stat
          label="To do"
          value={String(totals.open + totals.doing)}
          hint="Open and in progress"
        />
        <Stat label="In progress" value={String(totals.doing)} />
        <Stat
          label="Done"
          value={String(totals.done)}
          hint="Marked done by someone"
        />
        <Stat
          label="Gone on re-check"
          value={String(totals.autoVerified)}
          hint="Closed because the problem was gone, not because someone ticked it"
        />
        <Stat
          label="Click upside left"
          value={hasGsc ? `~${totals.potentialClicks.toLocaleString()}` : "-"}
          hint="A guess from a typical click curve. Use it to order work."
        />
      </dl>

      {inputs && !inputs.site ? (
        <p className="o-hint">
          The site isn't connected, so internal link, on-page and content tasks
          are missing. Connect your website in SEO Lab to add them.
        </p>
      ) : null}
      {!hasGsc ? (
        <p className="o-hint">
          Search Console isn't connected yet, so tasks aren't ranked by traffic
          and the click upside is blank. Everything else still works.
        </p>
      ) : null}

      {waiting.length > 0 ? (
        <section className="grid gap-2 rounded-lg border border-[var(--o-line)] p-3">
          <h3 className="text-[13px] font-semibold">
            Waiting for your approval ({waiting.length})
          </h3>
          <ul className="grid gap-3">
            {waiting.map((t) => (
              <li key={t.id} className="grid gap-1">
                <span className="text-[13px] font-medium">{t.title}</span>
                <Proposal task={t} teamwork={rank.teamwork} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {first.length > 0 ? (
        <section className="grid gap-2 rounded-lg border border-[var(--o-line)] p-3">
          <h3 className="text-[13px] font-semibold">Start here this week</h3>
          <p className="o-hint">
            Work under way first, then the best payoff for the effort, mixed
            across areas. Open the area to see the steps.
          </p>
          <ol className="grid gap-1 text-[13px]">
            {first.map((t) => (
              <li key={t.id} className="flex flex-wrap items-baseline gap-2">
                <button
                  type="button"
                  className="text-left underline-offset-2 hover:underline"
                  onClick={() => {
                    setCategory(t.category);
                    setFilter("live");
                  }}
                >
                  {t.title}
                </button>
                <span className="o-hint">
                  {CATEGORY_LABEL[t.category]} ·{" "}
                  {EFFORT_LABEL[effortOf(t.type)]}
                  {t.assignee ? ` · ${t.assignee}` : ""}
                  {t.dueDate ? ` · due ${t.dueDate}` : ""}
                </span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => {
            const count = tasks.filter(
              (t) => t.category === c && inFilter(t, "live"),
            ).length;
            return (
              <button
                key={c}
                type="button"
                role="tab"
                aria-selected={category === c}
                className={`o-btn o-sm ${category === c ? "o-btn-primary" : "o-btn-secondary"}`}
                onClick={() => setCategory(c)}
              >
                {CATEGORY_LABEL[c]} ({count})
              </button>
            );
          })}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <select
            className="o-input o-sm"
            aria-label="Show"
            value={filter}
            onChange={(e) => {
              const next = FILTERS.find((f) => f === e.target.value);
              if (next) setFilter(next);
            }}
          >
            {FILTERS.map((f) => (
              <option key={f} value={f}>
                {FILTER_LABEL[f]}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="o-btn o-sm o-btn-secondary"
            onClick={() => setAdding(true)}
          >
            <PlusIcon size={14} />
            Add task
          </button>
          <button
            type="button"
            className="o-btn o-sm o-btn-secondary"
            disabled={rank.sync.isPending || !rank.generated}
            onClick={() => rank.sync.mutate()}
          >
            <ArrowsClockwiseIcon size={14} />
            {rank.sync.isPending ? "Re-checking..." : "Re-check now"}
          </button>
        </div>
      </div>

      {adding ? (
        <AddTaskForm
          busy={rank.addTask.isPending}
          failed={rank.addTask.isError}
          defaultCategory={category}
          onAdd={(input) => rank.addTask.mutateAsync(input)}
          onClose={() => setAdding(false)}
        />
      ) : null}

      <p className="o-hint">{CATEGORY_HELP[category]}</p>

      {rank.sync.isError ? (
        <p className="o-status-error">
          Couldn't save the tasks. Try Re-check again.
        </p>
      ) : null}
      {rank.setStatus.isError ? (
        <p className="o-status-error">Couldn't update that task. Try again.</p>
      ) : null}

      {rank.stored.isPending || rank.inputs.isPending ? (
        <p className="o-hint">Reading the site and the last audit...</p>
      ) : shown.length === 0 ? (
        <p className="o-hint">
          {filter === "live"
            ? `Nothing left to do under ${CATEGORY_LABEL[category]}. Re-check after the next change to see if anything new turns up.`
            : `No ${FILTER_LABEL[filter].toLowerCase()} tasks here yet.`}
        </p>
      ) : (
        <ul className="divide-y divide-[var(--o-line)]">
          {shown.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              busy={rank.setStatus.isPending}
              teamwork={rank.teamwork}
              onStatus={(status) => setStatus(task, status)}
              onDelete={
                task.source === "manual"
                  ? () => rank.removeTask.mutate(task.id)
                  : undefined
              }
              impact={
                task.status === "done" &&
                task.category !== "local" &&
                task.url &&
                hasGsc
                  ? impactOf(
                      task.baseline,
                      measure(rows, task.url, task.query, range),
                      task.doneAt,
                      today,
                    )
                  : null
              }
            />
          ))}
        </ul>
      )}
      <p className="o-hint">
        Tasks are kept between visits. Marking one done records the page's
        clicks and average spot that day and adds it to the change log. Once a
        full 28 days have passed, the screen shows what moved against the 28
        days before. If a problem is gone when the list re-checks, it closes
        itself. If a task you marked done is still found three days later, it
        reopens.
      </p>
    </div>
  );
}
