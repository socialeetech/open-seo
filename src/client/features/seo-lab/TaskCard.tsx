import { useState } from "react";
import { CaretDownIcon, CaretRightIcon } from "@phosphor-icons/react";
import { pathOf } from "@/shared/seo-plan/ctr";
import type { LocalImpact } from "@/shared/local-intel/impact";
import type { Impact } from "@/shared/seo-tasks/impact";
import type { StoredTask, TaskStatus } from "@/shared/seo-tasks/types";
import { EFFORT_LABEL, effortOf } from "@/shared/seo-tasks/startHere";
import { Score } from "./PlanTables";
import { Proposal } from "./Proposal";
import type { TaskTeamwork } from "./useTaskTeamwork";

const APPROVAL_LABEL = {
  requested: "Needs approval",
  approved: "Approved",
  declined: "Declined",
} as const;

const SOURCE_LABEL = {
  gsc: "Search Console",
  site: "Site read",
  audit: "Site audit",
  ga4: "Analytics",
  watch: "Drop watch",
  agent: "Asked by an agent",
  manual: "Added by the team",
  local: "Map scans",
  gbp: "Business Profile",
  web: "Website check",
  reviews: "Reviews",
  setup: "Location details",
  organic: "Local search queries",
} as const;

const sign = (n: number) => (n > 0 ? `+${n}` : String(n));

function ImpactLine({ impact }: { impact: Impact }) {
  if (!impact.ready) {
    return (
      <p className="o-hint">
        Impact shows in {impact.daysLeft}{" "}
        {impact.daysLeft === 1 ? "day" : "days"}, once there are 28 full days to
        compare.
      </p>
    );
  }
  const tone =
    impact.verdict === "up"
      ? "text-[#15803d]"
      : impact.verdict === "down"
        ? "text-[#dc2626]"
        : "text-[var(--o-ink-2)]";
  return (
    <div className="text-[12px]">
      <span className={`font-medium ${tone}`}>
        {impact.clicks === 0 ? "No change" : `${sign(impact.clicks)} clicks`}
        {impact.position === null
          ? ""
          : `, spot ${impact.position < 0 ? "up" : impact.position > 0 ? "down" : "same"} ${Math.abs(impact.position)}`}
      </span>
      <span className="text-[var(--o-ink-2)]">
        {" "}
        vs the 28 days before. {impact.note}
      </span>
    </div>
  );
}

function LocalImpactLine({ impact }: { impact: LocalImpact }) {
  if (!impact.ready) {
    return (
      <p className="o-hint">
        {impact.reason === "wait"
          ? `Map impact shows in ${impact.daysLeft} ${impact.daysLeft === 1 ? "day" : "days"}. Local results are slow to react.`
          : "Run a new check on the map to see what this changed. It needs a scan taken after the task was done."}
      </p>
    );
  }
  const tone =
    impact.verdict === "up"
      ? "text-[#15803d]"
      : impact.verdict === "down"
        ? "text-[#dc2626]"
        : "text-[var(--o-ink-2)]";
  return <p className={`text-[12px] ${tone}`}>{impact.note}</p>;
}

type Props = {
  task: StoredTask;
  impact: Impact | null;
  /** For tasks about the map, judged on the visibility score. */
  localImpact?: LocalImpact | null;
  busy: boolean;
  teamwork: TaskTeamwork;
  onStatus: (status: TaskStatus) => void;
  /** Only for tasks the team added. */
  onDelete?: () => void;
};

function Actions({
  task,
  busy,
  onStatus,
}: Pick<Props, "task" | "busy" | "onStatus">) {
  const btn = (label: string, status: TaskStatus, primary = false) => (
    <button
      type="button"
      disabled={busy}
      className={`o-btn o-sm ${primary ? "o-btn-primary" : "o-btn-secondary"}`}
      onClick={() => onStatus(status)}
    >
      {label}
    </button>
  );
  if (task.status === "open") {
    return (
      <>
        {btn("Start", "doing")}
        {btn("Mark done", "done", true)}
        {btn("Dismiss", "dismissed")}
      </>
    );
  }
  if (task.status === "doing") {
    return (
      <>
        {btn("Mark done", "done", true)}
        {btn("Back to open", "open")}
        {btn("Dismiss", "dismissed")}
      </>
    );
  }
  return <>{btn("Reopen", "open")}</>;
}

/** Who is on it and by when. */
function OwnerForm({
  task,
  teamwork,
}: {
  task: StoredTask;
  teamwork: TaskTeamwork;
}) {
  const [assignee, setAssignee] = useState(task.assignee ?? "");
  const [dueDate, setDueDate] = useState(task.dueDate ?? "");
  const { save } = teamwork;
  const changed =
    assignee.trim() !== (task.assignee ?? "") ||
    dueDate !== (task.dueDate ?? "");
  return (
    <form
      className="grid items-center gap-2 sm:grid-cols-[14rem_10rem_auto_1fr] sm:justify-items-start"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate({
          id: task.id,
          assignee: assignee.trim() || null,
          dueDate: dueDate || null,
        });
      }}
    >
      <input
        className="o-input o-sm"
        aria-label="Owner"
        placeholder="Who's on it?"
        maxLength={80}
        value={assignee}
        onChange={(e) => setAssignee(e.target.value)}
      />
      <input
        type="date"
        className="o-input o-sm"
        aria-label="Due date"
        value={dueDate}
        onChange={(e) => setDueDate(e.target.value)}
      />
      <button
        type="submit"
        className="o-btn o-sm o-btn-secondary"
        disabled={!changed || save.isPending}
      >
        Save
      </button>
      {save.isError ? (
        <span className="o-status-error">Couldn't save that. Try again.</span>
      ) : null}
    </form>
  );
}

/** One thing to fix, with how to fix it and how we'll know it worked. */
export function TaskCard(props: Props) {
  const { task, impact } = props;
  const [open, setOpen] = useState(false);
  const Caret = open ? CaretDownIcon : CaretRightIcon;
  const finished = task.status === "done" || task.status === "dismissed";
  return (
    <li className={`py-2.5 ${finished ? "opacity-70" : ""}`}>
      <div className="flex gap-3">
        <div className="w-24 shrink-0 pt-0.5 text-[13px]">
          <Score value={task.priority} />
        </div>
        <div className="min-w-0 flex-1">
          <button
            type="button"
            className="flex w-full items-start gap-1.5 text-left text-[13px] font-medium"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <Caret size={14} className="mt-0.5 shrink-0" />
            <span>{task.title}</span>
          </button>
          <div className="ml-5 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[var(--o-ink-2)]">
            <span className="o-chip">{SOURCE_LABEL[task.source]}</span>
            <span className="o-chip">{EFFORT_LABEL[effortOf(task.type)]}</span>
            {task.status === "doing" ? (
              <span className="o-chip">In progress</span>
            ) : null}
            {task.status === "done" ? (
              <span className="o-chip">
                {task.autoResolved ? "Gone on re-check" : "Done"}
              </span>
            ) : null}
            {task.status === "dismissed" ? (
              <span className="o-chip">
                {task.autoResolved ? "Dropped on re-check" : "Dismissed"}
              </span>
            ) : null}
            {task.approval ? (
              <span className="o-chip">{APPROVAL_LABEL[task.approval]}</span>
            ) : null}
            {task.assignee ? <span>{task.assignee}</span> : null}
            {task.dueDate ? <span>due {task.dueDate}</span> : null}
            {task.url ? (
              <a
                className="underline"
                href={task.url}
                target="_blank"
                rel="noreferrer"
              >
                {pathOf(task.url)}
              </a>
            ) : null}
            {task.estClicks ? (
              <span>
                about {task.estClicks.toLocaleString()} clicks a month
              </span>
            ) : null}
          </div>
          {open ? (
            <div className="ml-5 mt-2 grid gap-2 text-[13px]">
              <p className="text-[var(--o-ink-2)]">{task.detail}</p>
              {task.steps.length > 0 ? (
                <ol className="list-decimal space-y-1 pl-5">
                  {task.steps.map((step, i) => (
                    <li key={`${i}-${step.slice(0, 24)}`}>{step}</li>
                  ))}
                </ol>
              ) : null}
              {task.evidence.length > 0 ? (
                <ul className="list-disc space-y-0.5 pl-5 text-[12px] text-[var(--o-ink-2)]">
                  {task.evidence.map((line, i) => (
                    <li key={`${i}-${line.slice(0, 24)}`}>{line}</li>
                  ))}
                </ul>
              ) : null}
              {task.expect ? (
                <p className="text-[12px]">
                  <span className="font-medium">How we'll know: </span>
                  {task.expect}
                </p>
              ) : null}
              <Proposal task={task} teamwork={props.teamwork} />
              {finished ? null : (
                <OwnerForm task={task} teamwork={props.teamwork} />
              )}
            </div>
          ) : null}
          {impact ? (
            <div className="ml-5 mt-1.5">
              <ImpactLine impact={impact} />
            </div>
          ) : null}
          {props.localImpact ? (
            <div className="ml-5 mt-1.5">
              <LocalImpactLine impact={props.localImpact} />
            </div>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-wrap content-start justify-end gap-1.5">
          <Actions task={task} busy={props.busy} onStatus={props.onStatus} />
          {props.onDelete ? (
            <button
              type="button"
              disabled={props.busy}
              className="o-btn o-sm o-btn-secondary"
              onClick={props.onDelete}
            >
              Delete
            </button>
          ) : null}
        </div>
      </div>
    </li>
  );
}
