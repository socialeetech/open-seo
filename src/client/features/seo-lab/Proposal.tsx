import { SafeExternalLink } from "@/client/components/SafeExternalLink";
import type { StoredTask } from "@/shared/seo-tasks/types";
import type { TaskTeamwork } from "./useTaskTeamwork";

/** The change someone wants to make, with a yes or no while it's waiting. */
export function Proposal({
  task,
  teamwork,
}: {
  task: StoredTask;
  teamwork: TaskTeamwork;
}) {
  if (!task.proposal && !task.draftUrl) return null;
  const { decide } = teamwork;
  const answer = (approval: "approved" | "declined", label: string) => (
    <button
      type="button"
      disabled={decide.isPending}
      className="o-btn o-sm o-btn-secondary"
      onClick={() => decide.mutate({ id: task.id, approval })}
    >
      {label}
    </button>
  );
  return (
    <div className="grid gap-2 text-[13px]">
      {task.proposal ? (
        <p className="whitespace-pre-wrap">{task.proposal}</p>
      ) : null}
      {task.draftUrl ? (
        <SafeExternalLink
          url={task.draftUrl}
          label="Open the draft"
          className="inline-flex items-center gap-1 underline"
        />
      ) : null}
      {task.approval === "requested" ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {answer("approved", "Approve")}
          {answer("declined", "Decline")}
          {decide.isError ? (
            <span className="o-status-error">
              Couldn't save that. Reload and try again.
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
