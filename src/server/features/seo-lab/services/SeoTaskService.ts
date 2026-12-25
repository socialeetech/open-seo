import { LocalIntelService } from "@/server/features/local-seo/services/LocalIntelService";
import { latestAuditForTasks } from "@/server/features/audit/repositories/auditTaskQueries";
import { SeoLabRepository } from "@/server/features/seo-lab/repositories/SeoLabRepository";
import {
  SeoTaskRepository,
  type TaskDetails,
} from "@/server/features/seo-lab/repositories/SeoTaskRepository";
import { ProjectContextRepository } from "@/server/features/project-context/repositories/ProjectContextRepository";
import { SeoPlanService } from "@/server/features/seo-lab/services/SeoPlanService";
import { AppError } from "@/server/lib/errors";
import { settle } from "@/server/features/seo-lab/services/PageInsightsService";
import { SiteScanService } from "@/server/features/seo-lab/services/SiteScanService";
import { getPlaybookInputs } from "@/server/features/seo-lab/services/playbookInputs";
import { planSync, type ExistingTask } from "@/shared/seo-tasks/sync";
import { totalsOf } from "@/shared/seo-tasks/summary";
import type {
  StoredTask,
  TaskBaseline,
  TaskCategory,
  TaskDraft,
  TaskSource,
  TaskStatus,
} from "@/shared/seo-tasks/types";

// The tasks come from three reads: Search Console, the WordPress site and the
// last finished audit. The browser runs the rules over them (they're heavy for
// a Worker's CPU budget) and posts the result back here to be kept.

async function getInputs(projectId: string) {
  const [site, audit] = await Promise.all([
    settle(() => SiteScanService.getSiteInputs(projectId)),
    settle(() => latestAuditForTasks(projectId)),
  ]);
  const playbook = await getPlaybookInputs(
    projectId,
    site.value?.siteUrl ?? null,
  );
  return {
    site: site.value,
    siteStatus: site.status,
    audit: audit.value,
    ...playbook,
  };
}

async function list(projectId: string) {
  const [tasks, snapshots, keyPages] = await Promise.all([
    SeoTaskRepository.list(projectId),
    SeoTaskRepository.listSnapshots(projectId),
    ProjectContextRepository.listKeyPages(projectId),
  ]);
  return {
    tasks,
    snapshots,
    /** Where a visit turns into an enquiry or a sale. */
    moneyPages: keyPages.filter((p) => p.role === "money").map((p) => p.url),
  };
}

async function sync(input: {
  projectId: string;
  drafts: TaskDraft[];
  detectedKeys: string[];
  completeSources: TaskSource[];
  /** Saved suggestions that no longer hold; see planSync. */
  withdrawnKeys?: string[];
  gsc: { clicks: number; impressions: number; position: number | null } | null;
  /** Set to sync only part of the list, like one location's local tasks. */
  scope?: { keyPrefix: string; canReopen: (task: ExistingTask) => boolean };
}) {
  const now = new Date();
  const nowIso = now.toISOString();
  const scope = input.scope;
  const existing = (
    await SeoTaskRepository.listExisting(input.projectId)
  ).filter((e) => !scope || e.key.startsWith(scope.keyPrefix));
  const plan = planSync({
    canReopen: scope?.canReopen,
    existing,
    drafts: input.drafts,
    detectedKeys: new Set(input.detectedKeys),
    completeSources: new Set(input.completeSources),
    withdrawnKeys: new Set(input.withdrawnKeys),
    now,
  });
  await SeoTaskRepository.applyPlan(input.projectId, plan, nowIso);
  const tasks = await SeoTaskRepository.list(input.projectId);
  // The daily progress snapshot belongs to the full sync, which has the Search
  // Console numbers. A partial sync would overwrite them with blanks.
  if (!scope) {
    const totals = totalsOf(tasks);
    await SeoTaskRepository.saveSnapshot(input.projectId, nowIso.slice(0, 10), {
      open: totals.open,
      doing: totals.doing,
      done: totals.done,
      potentialClicks: totals.potentialClicks,
      byCategory: totals.byCategory,
      gscClicks: input.gsc?.clicks ?? null,
      gscImpressions: input.gsc?.impressions ?? null,
      gscPosition: input.gsc?.position ?? null,
    });
  }
  const snapshots = await SeoTaskRepository.listSnapshots(input.projectId);
  return {
    tasks,
    snapshots,
    changes: {
      added: plan.insert.length,
      refreshed: plan.refresh.length,
      autoResolved: plan.resolve.length,
      withdrawn: plan.withdraw.length,
    },
  };
}

const LOG_CATEGORY: Record<
  TaskCategory,
  "content" | "technical" | "links" | "other"
> = {
  links: "links",
  content: "content",
  onpage: "content",
  technical: "technical",
  local: "other",
};

// What the page (or the map, for a local task) showed on the day the task was
// marked done, to compare against later. If that read fails the task is still
// marked done, it just has no before-and-after.
async function baselineFor(
  projectId: string,
  task: StoredTask,
): Promise<TaskBaseline | null> {
  if (task.category !== "local") {
    return task.url
      ? SeoPlanService.measurePage(projectId, task.url, task.query)
      : null;
  }
  const local = await LocalIntelService.baselineFor(projectId, task).catch(
    () => null,
  );
  if (!local) return null;
  const day = local.at.slice(0, 10);
  return {
    clicks: 0,
    impressions: 0,
    position: 0,
    start: day,
    end: day,
    local,
  };
}

async function requireTask(projectId: string, id: string) {
  const task = await SeoTaskRepository.getOne(projectId, id);
  if (!task)
    throw new AppError("NOT_FOUND", "That task isn't in this project.");
  return task;
}

async function setStatus(input: {
  projectId: string;
  id: string;
  status: TaskStatus;
  /** Sent by the browser, which already has the page's numbers. */
  baseline: TaskBaseline | null;
  by?: "user" | "mcp";
}) {
  const nowIso = new Date().toISOString();
  const before = await requireTask(input.projectId, input.id);
  const baseline =
    input.status === "done"
      ? (input.baseline ?? (await baselineFor(input.projectId, before)))
      : null;
  const task = await SeoTaskRepository.updateStatus({
    projectId: input.projectId,
    id: input.id,
    status: input.status,
    baseline,
    nowIso,
  });
  // A finished task goes in the change log, so the edit-impact readout can
  // measure it alongside everything else that was changed.
  if (task && input.status === "done") {
    await SeoLabRepository.insertChange({
      projectId: input.projectId,
      changeDate: nowIso.slice(0, 10),
      url: task.url,
      category: LOG_CATEGORY[task.category],
      summary: `Task done: ${task.title}`.slice(0, 280),
      createdBy: input.by ?? "user",
      externalId: `task:${task.id}`,
    });
  }
  return task;
}

/**
 * Who is on it, by when, and the change they want to make. A new proposal or a
 * new draft always goes back to a person: an earlier yes was to something else.
 */
async function setDetails(
  projectId: string,
  id: string,
  details: Omit<TaskDetails, "approval">,
) {
  const task = await requireTask(projectId, id);
  const asks =
    (details.proposal && details.proposal !== task.proposal) ||
    (details.draftUrl && details.draftUrl !== task.draftUrl);
  return SeoTaskRepository.updateDetails(
    projectId,
    id,
    { ...details, ...(asks ? { approval: "requested" } : {}) },
    new Date().toISOString(),
  );
}

/** A person's answer. Only the app calls this: an agent can ask, not agree. */
async function decide(
  projectId: string,
  id: string,
  approval: "approved" | "declined",
) {
  const answered = await SeoTaskRepository.decide(
    projectId,
    id,
    approval,
    new Date().toISOString(),
  );
  if (!answered)
    throw new AppError("CONFLICT", "Nothing is waiting for approval there.");
}

/** An agent's edit. It can't finish work a person hasn't agreed to. */
async function updateFromAgent(input: {
  projectId: string;
  id: string;
  status?: TaskStatus;
  details: Omit<TaskDetails, "approval">;
}) {
  const { projectId, id, status, details } = input;
  // Its wording is what a person says yes to, so an agent can't touch it.
  if ((await requireTask(projectId, id)).type === "paid_lookup")
    throw new AppError(
      "VALIDATION_ERROR",
      "This is a request to spend money. Only a person can answer or change it.",
    );
  let task =
    Object.keys(details).length > 0
      ? await setDetails(projectId, id, details)
      : await requireTask(projectId, id);
  if (!status) return task;
  if (status === "done" && task?.approval && task.approval !== "approved") {
    throw new AppError(
      "VALIDATION_ERROR",
      task.approval === "requested"
        ? "This change is waiting for a person to approve it in the Action plan. Don't publish it or mark it done until they have."
        : "A person declined this change. Send a new proposal instead of marking it done.",
    );
  }
  task = await setStatus({ projectId, id, status, baseline: null, by: "mcp" });
  return task;
}

async function addManual(input: {
  projectId: string;
  title: string;
  detail: string;
  steps: string[];
  category: TaskCategory;
  url: string | null;
  priority: number;
}) {
  return SeoTaskRepository.insertManual({
    ...input,
    nowIso: new Date().toISOString(),
  });
}

async function removeManual(projectId: string, id: string) {
  await SeoTaskRepository.removeManual(projectId, id);
}

export const SeoTaskService = {
  getInputs,
  list,
  sync,
  setStatus,
  setDetails,
  decide,
  updateFromAgent,
  addManual,
  removeManual,
};
