import { useEffect, useMemo, useRef } from "react";
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { seoTasksQuery } from "@/client/features/seo-lab/seoLabQueries";
import { getGbpOverview, getGbpStatus } from "@/serverFunctions/gbp";
import { getLocalIntel, syncLocalTasks } from "@/serverFunctions/local-intel";
import { updateSeoTask } from "@/serverFunctions/seoTasks";
import { buildLeague, sectorLeaders } from "@/shared/local-intel/competitors";
import { diagnose } from "@/shared/local-intel/diagnose";
import { generateLocalTasks } from "@/shared/local-intel/tasks";
import { trackerOfKey } from "@/shared/local-intel/taskKit";
import { checkTrend } from "@/shared/local-intel/visibility";
import type { Finding } from "@/shared/local-seo-audit/types";
import type {
  TaskDraft,
  TaskSource,
  TaskStatus,
} from "@/shared/seo-tasks/types";

export const localIntelQuery = (projectId: string, trackerId: string) =>
  queryOptions({
    queryKey: ["localIntel", projectId, trackerId],
    queryFn: () => getLocalIntel({ data: { projectId, trackerId } }),
    staleTime: 60_000,
    retry: false,
  });

/**
 * The profile review's findings, if a Business Profile is linked and Google
 * answers. Null when it isn't, so its tasks are never closed on a failed read.
 */
function useProfileFindings(projectId: string, trackerId: string) {
  const status = useQuery({
    queryKey: ["localSeo", projectId, "gbp", trackerId, "status"],
    queryFn: () => getGbpStatus({ data: { projectId, trackerId } }),
  });
  const linked = !!status.data?.link;
  const overview = useQuery({
    queryKey: ["localSeo", projectId, "gbp", trackerId, "overview"],
    queryFn: () => getGbpOverview({ data: { projectId, trackerId } }),
    enabled: linked,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
  const findings: Finding[] | null = overview.data?.findings ?? null;
  return { status, overview, findings, linked };
}

type Options = {
  projectId: string;
  trackerId: string;
  /** From the website check, once someone has run it this visit. */
  siteFindings: Finding[] | null;
  website: string | null;
  /** Drafts from the other modules, with the sources they read in full. */
  extra: TaskDraft[];
  extraSources: TaskSource[];
};

/** Loads a location, runs the analysis, and keeps its tasks. */
export function useLocalIntel(o: Options) {
  const queryClient = useQueryClient();
  const intelQuery = useQuery(localIntelQuery(o.projectId, o.trackerId));
  const stored = useQuery(seoTasksQuery(o.projectId));
  const profile = useProfileFindings(o.projectId, o.trackerId);
  const lastSynced = useRef("");

  const intel = intelQuery.data?.intel ?? null;
  const analysis = useMemo(() => {
    if (!intel) return null;
    const tracker = intel.tracker;
    return {
      diagnoses: diagnose(tracker, intel),
      league: buildLeague(tracker, intel),
      sectors: sectorLeaders(tracker, intel),
      trend: checkTrend(intel.scans, tracker.gridSize),
    };
  }, [intel]);

  const generated = useMemo(() => {
    if (!analysis) return null;
    return generateLocalTasks({
      scope: { trackerId: o.trackerId, label: null, website: o.website },
      diagnoses: analysis.diagnoses,
      league: analysis.league,
      sectors: analysis.sectors,
      siteFindings: o.siteFindings,
      gbpFindings: profile.findings,
      extra: o.extra,
      extraSources: o.extraSources,
    });
  }, [
    analysis,
    o.trackerId,
    o.website,
    o.siteFindings,
    profile.findings,
    o.extra,
    o.extraSources,
  ]);

  const sync = useMutation({
    mutationFn: () => {
      if (!generated) throw new Error("Nothing to save yet.");
      return syncLocalTasks({
        data: {
          projectId: o.projectId,
          trackerId: o.trackerId,
          drafts: generated.drafts,
          detectedKeys: generated.detectedKeys,
          completeSources: generated.completeSources,
        },
      });
    },
    onSuccess: (result) =>
      queryClient.setQueryData(seoTasksQuery(o.projectId).queryKey, {
        tasks: result.tasks,
        snapshots: result.snapshots,
      }),
  });

  const setStatus = useMutation({
    mutationFn: (input: { id: string; status: TaskStatus }) =>
      updateSeoTask({
        data: { projectId: o.projectId, ...input, baseline: null },
      }),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: seoTasksQuery(o.projectId).queryKey,
      }),
  });

  // Saves whenever what was found changes, and not on every render: the
  // signature is the sorted keys with their priorities and the sources read.
  const signature = generated
    ? `${generated.drafts.map((d) => `${d.key}@${d.priority}`).join("|")}#${generated.completeSources.join(",")}`
    : "";
  const { mutate } = sync;
  const ready = stored.data !== undefined;
  useEffect(() => {
    if (!ready || !signature || signature === lastSynced.current) return;
    lastSynced.current = signature;
    mutate();
  }, [ready, signature, mutate]);

  const tasks = useMemo(
    () =>
      (stored.data?.tasks ?? []).filter(
        (t) => trackerOfKey(t.key) === o.trackerId,
      ),
    [stored.data, o.trackerId],
  );

  return {
    intelQuery,
    intel,
    analysis,
    generated,
    profile,
    tasks,
    tasksLoading: stored.isPending,
    sync,
    setStatus,
  };
}

export type LocalIntelState = ReturnType<typeof useLocalIntel>;
export type LocalAnalysis = NonNullable<LocalIntelState["analysis"]>;
