import { latestAuditForTasks } from "@/server/features/audit/repositories/auditTaskQueries";
import { SeoLabRepository } from "@/server/features/seo-lab/repositories/SeoLabRepository";
import { SeoTaskRepository } from "@/server/features/seo-lab/repositories/SeoTaskRepository";
import { settle } from "@/server/features/seo-lab/services/PageInsightsService";
import { SiteScanService } from "@/server/features/seo-lab/services/SiteScanService";
import { planSync } from "@/shared/seo-tasks/sync";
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
  return {
    site: site.value,
    siteStatus: site.status,
    audit: audit.value,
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
}) {
  const now = new Date();
  const nowIso = now.toISOString();
  const existing = await SeoTaskRepository.listExisting(input.projectId);
  const plan = planSync({
    existing,
    drafts: input.drafts,
    detectedKeys: new Set(input.detectedKeys),
    completeSources: new Set(input.completeSources),
    now,
  });
  await SeoTaskRepository.applyPlan(input.projectId, plan, nowIso);
  const tasks = await SeoTaskRepository.list(input.projectId);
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

const LOG_CATEGORY: Record<TaskCategory, "content" | "technical" | "links"> = {
  links: "links",
  content: "content",
  onpage: "content",
  technical: "technical",
};

async function setStatus(input: {
  projectId: string;
  id: string;
  status: TaskStatus;
  baseline: TaskBaseline | null;
}) {
  const nowIso = new Date().toISOString();
  const task = await SeoTaskRepository.updateStatus({ ...input, nowIso });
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

export const SeoTaskService = { getInputs, list, sync, setStatus };
