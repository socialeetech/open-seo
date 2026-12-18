import { LocalIntelService } from "@/server/features/local-seo/services/LocalIntelService";
import { latestAuditForTasks } from "@/server/features/audit/repositories/auditTaskQueries";
import { SeoLabRepository } from "@/server/features/seo-lab/repositories/SeoLabRepository";
import { SeoTaskRepository } from "@/server/features/seo-lab/repositories/SeoTaskRepository";
import { settle } from "@/server/features/seo-lab/services/PageInsightsService";
import { SiteScanService } from "@/server/features/seo-lab/services/SiteScanService";
import { getPlaybookInputs } from "@/server/features/seo-lab/services/playbookInputs";
import { planSync, type ExistingTask } from "@/shared/seo-tasks/sync";
import { totalsOf } from "@/shared/seo-tasks/summary";
import type {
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
  const [tasks, snapshots] = await Promise.all([
    SeoTaskRepository.list(projectId),
    SeoTaskRepository.listSnapshots(projectId),
  ]);
  return { tasks, snapshots };
}

async function sync(input: {
  projectId: string;
  drafts: TaskDraft[];
  detectedKeys: string[];
  completeSources: TaskSource[];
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

// A local task is judged on the map score, which only the server can read in
// one step, so it takes the baseline itself. If that read fails the task is
// still marked done, it just has no before-and-after.
async function localBaselineFor(
  projectId: string,
  input: { id: string; status: TaskStatus },
): Promise<TaskBaseline | null> {
  if (input.status !== "done") return null;
  const task = await SeoTaskRepository.getOne(projectId, input.id);
  if (!task || task.category !== "local") return null;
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

async function setStatus(input: {
  projectId: string;
  id: string;
  status: TaskStatus;
  baseline: TaskBaseline | null;
}) {
  const nowIso = new Date().toISOString();
  const baseline =
    input.baseline ?? (await localBaselineFor(input.projectId, input));
  const task = await SeoTaskRepository.updateStatus({
    ...input,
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
      createdBy: "user",
      externalId: `task:${task.id}`,
    });
  }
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
  addManual,
  removeManual,
};
