import { and, eq, gte, inArray } from "drizzle-orm";
import { db } from "@/db";
import { projectChangeLog, seoTasks } from "@/db/schema";
import { SeoLabService } from "@/server/features/seo-lab/services/SeoLabService";
import { HistoryService } from "@/server/features/seo-lab/services/HistoryService";
import { GrowthService } from "@/server/features/growth/services/GrowthService";
import { METRIC_LABEL, progressOf, type Metric } from "@/shared/growth/growth";

// What the team is doing about the numbers: tasks, experiments, targets and
// the change log, rolled up so the dashboard can show progress and what is
// waiting on someone.

const HIGH_PRIORITY = 70;

const daysAgo = (n: number) =>
  new Date(Date.now() - n * 86_400_000).toISOString();

async function tasks(projectId: string) {
  const monthStart = `${new Date().toISOString().slice(0, 7)}-01`;
  const rows = await db
    .select({
      status: seoTasks.status,
      priority: seoTasks.priority,
      category: seoTasks.category,
      doneAt: seoTasks.doneAt,
    })
    .from(seoTasks)
    .where(
      and(
        eq(seoTasks.projectId, projectId),
        inArray(seoTasks.status, ["open", "doing", "done"]),
      ),
    );
  const open = rows.filter((r) => r.status !== "done");
  return {
    open: open.length,
    doing: rows.filter((r) => r.status === "doing").length,
    high: open.filter((r) => r.priority >= HIGH_PRIORITY).length,
    doneThisMonth: rows.filter((r) => r.doneAt && r.doneAt >= monthStart)
      .length,
    doneTotal: rows.filter((r) => r.status === "done").length,
  };
}

async function changes(projectId: string) {
  const rows = await db
    .select({ id: projectChangeLog.id })
    .from(projectChangeLog)
    .where(
      and(
        eq(projectChangeLog.projectId, projectId),
        gte(projectChangeLog.createdAt, daysAgo(30)),
      ),
    );
  return { last30Days: rows.length };
}

async function experiments(projectId: string) {
  const list = await SeoLabService.listExperiments(projectId);
  const running = list.filter((e) => e.status === "running");
  return {
    running: running.length,
    concluded: list.filter((e) => e.status === "concluded").length,
    ready: running.flatMap((e) =>
      e.reading
        ? [
            {
              code: e.code,
              kind: e.reading.kind,
              tone: e.reading.tone,
              headline: e.reading.headline,
            },
          ]
        : [],
    ),
  };
}

async function targets(projectId: string) {
  const growth = await GrowthService.get(projectId);
  const items = growth.targets.map((t) => {
    const metric: Metric = t.metric;
    const progress = progressOf(
      {
        metric,
        target: t.target,
        startValue: t.startValue,
        createdOn: t.createdOn,
        dueDate: t.dueDate,
      },
      growth.series[metric],
      growth.today,
    );
    return {
      id: t.id,
      label: METRIC_LABEL[metric],
      target: t.target,
      current: progress.current,
      percent: progress.percent,
      status: progress.status,
      daysLeft: progress.daysLeft,
    };
  });
  return items;
}

async function settle<T>(run: () => Promise<T>): Promise<T | null> {
  try {
    return await run();
  } catch (error) {
    console.error("Dashboard work read failed", error);
    return null;
  }
}

async function get(projectId: string) {
  const [taskCounts, changeCounts, experimentList, targetList, history] =
    await Promise.all([
      settle(() => tasks(projectId)),
      settle(() => changes(projectId)),
      settle(() => experiments(projectId)),
      settle(() => targets(projectId)),
      settle(() => HistoryService.status(projectId)),
    ]);
  return {
    tasks: taskCounts,
    changes: changeCounts,
    experiments: experimentList,
    targets: targetList,
    history,
  };
}

export const DashboardWorkService = { get };
