import { planSync } from "@/shared/seo-tasks/sync";
import { useEffect, useMemo, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addSeoTask,
  removeSeoTask,
  syncSeoTasks,
  updateSeoTask,
} from "@/serverFunctions/seoTasks";
import type {
  Conflict,
  Decay,
  Demand,
  Opportunity,
  PlanSettings,
  Row,
} from "@/shared/seo-plan/types";
import { measure } from "@/shared/seo-tasks/impact";
import {
  buildContext,
  completeSources,
  generateTasks,
} from "@/shared/seo-tasks";
import type { TaskBaseline, TaskStatus } from "@/shared/seo-tasks/types";
import { withdrawnIdeas } from "@/shared/seo-tasks/withdraw";
import { useTaskTeamwork } from "./useTaskTeamwork";
import { seoTaskInputsQuery, seoTasksQuery } from "./seoLabQueries";

type Analysis = {
  rows: Row[];
  opportunities: Opportunity[];
  conflicts: Conflict[];
  decay: Decay[];
  demand: Demand[];
  settings: PlanSettings;
  hasGsc: boolean;
  capped: boolean;
  range: { start: string; end: string };
};

const today = () => new Date().toISOString().slice(0, 10);

function gscTotals(rows: Row[], hasGsc: boolean) {
  if (!hasGsc) return null;
  let clicks = 0;
  let impressions = 0;
  let weighted = 0;
  for (const row of rows) {
    clicks += row.clicks;
    impressions += row.impressions;
    weighted += row.position * row.impressions;
  }
  return {
    clicks,
    impressions,
    position:
      impressions > 0 ? Math.round((weighted / impressions) * 10) / 10 : null,
  };
}

/**
 * Finds the tasks (in the browser, from Search Console, the site and the last
 * audit), keeps them in the database, and runs once a day on its own so the
 * progress chart fills in.
 */
export function useRankTasks(projectId: string, analysis: Analysis) {
  const queryClient = useQueryClient();
  const inputs = useQuery(seoTaskInputsQuery(projectId));
  const stored = useQuery(seoTasksQuery(projectId));
  const ranAuto = useRef(false);

  const generated = useMemo(() => {
    if (!inputs.data) return null;
    const ctx = buildContext({
      rows: analysis.rows,
      opportunities: analysis.opportunities,
      conflicts: analysis.conflicts,
      decay: analysis.decay,
      demand: analysis.demand,
      settings: analysis.settings,
      site: inputs.data.site,
      audit: inputs.data.audit,
      hasGsc: analysis.hasGsc,
      engagement: new Map(
        inputs.data.engagement.map((e) => [
          e.key,
          {
            views: e.views,
            avgSeconds: e.avgSeconds,
            keyEvents: e.keyEvents,
            sessions: e.sessions,
            engagementRate: e.engagementRate,
            scrollRate: e.scrollRate,
          },
        ]),
      ),
      competitorTitles: inputs.data.competitorTitles,
      gbp: inputs.data.gbp,
      aiKeywords: inputs.data.aiKeywords,
      speed: inputs.data.speed,
    });
    const { drafts, detectedKeys } = generateTasks(ctx);
    const complete = completeSources({
      hasGsc: analysis.hasGsc && !analysis.capped,
      hasSite: !!inputs.data.site && !inputs.data.site.capped,
      hasAudit: !!inputs.data.audit,
      hasGa4: inputs.data.ga4Read,
    });
    return {
      drafts,
      detectedKeys,
      completeSources: complete,
      withdrawnKeys: withdrawnIdeas(
        ctx,
        stored.data?.tasks ?? [],
        new Set(detectedKeys),
        new Set(complete),
      ),
    };
  }, [inputs.data, analysis, stored.data]);

  const sync = useMutation({
    mutationFn: () => {
      if (!generated) throw new Error("Nothing to save yet.");
      return syncSeoTasks({
        data: {
          projectId,
          drafts: generated.drafts,
          detectedKeys: generated.detectedKeys,
          completeSources: generated.completeSources,
          withdrawnKeys: generated.withdrawnKeys,
          gsc: gscTotals(analysis.rows, analysis.hasGsc),
        },
      });
    },
    onSuccess: (result) =>
      queryClient.setQueryData(
        seoTasksQuery(projectId).queryKey,
        (old) =>
          old && { ...old, tasks: result.tasks, snapshots: result.snapshots },
      ),
  });

  const setStatus = useMutation({
    mutationFn: (input: {
      id: string;
      status: TaskStatus;
      baseline: TaskBaseline | null;
    }) => updateSeoTask({ data: { projectId, ...input } }),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: seoTasksQuery(projectId).queryKey,
      }),
  });

  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: seoTasksQuery(projectId).queryKey,
    });
  const addTask = useMutation({
    mutationFn: (
      input: Omit<Parameters<typeof addSeoTask>[0]["data"], "projectId">,
    ) => addSeoTask({ data: { projectId, ...input } }),
    onSuccess: refresh,
  });
  const removeTask = useMutation({
    mutationFn: (id: string) => removeSeoTask({ data: { projectId, id } }),
    onSuccess: refresh,
  });

  const teamwork = useTaskTeamwork(projectId);

  const lastDay = stored.data?.snapshots.at(-1)?.day ?? null;
  useEffect(() => {
    if (ranAuto.current || !generated || !stored.data) return;
    const empty = stored.data.tasks.length === 0 && generated.drafts.length > 0;
    // Rules change between visits, so a same-day save can be out of date.
    // Re-save once per visit when the plan would add or close anything.
    const plan = planSync({
      existing: stored.data.tasks.map((t) => ({
        id: t.id,
        key: t.key,
        status: t.status,
        source: t.source,
        doneAt: t.doneAt,
        autoResolved: t.autoResolved,
      })),
      drafts: generated.drafts,
      detectedKeys: new Set(generated.detectedKeys),
      completeSources: new Set(generated.completeSources),
      withdrawnKeys: new Set(generated.withdrawnKeys),
      now: new Date(),
      canReopen: () => false,
    });
    const outOfDate =
      plan.insert.length + plan.resolve.length + plan.withdraw.length > 0;
    if (!empty && !outOfDate && lastDay === today()) return;
    ranAuto.current = true;
    sync.mutate();
  }, [generated, stored.data, lastDay, sync]);

  const baselineFor = (url: string | null, query: string | null) =>
    url && analysis.hasGsc
      ? measure(analysis.rows, url, query, analysis.range)
      : null;

  return {
    inputs,
    stored,
    generated,
    sync,
    setStatus,
    addTask,
    removeTask,
    teamwork,
    baselineFor,
  };
}
