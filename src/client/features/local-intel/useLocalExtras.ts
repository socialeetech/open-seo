import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { seoPlanQuery } from "@/client/features/seo-lab/seoLabQueries";
import { getGbpReviews } from "@/serverFunctions/gbp";
import { checkLocalWebsite } from "@/serverFunctions/local-seo";
import { toRows } from "@/shared/seo-plan/aggregate";
import { citationTasks, type Nap } from "@/shared/local-intel/citations";
import { placesFromAddress } from "@/shared/local-intel/keywords";
import { findLocalQueries, organicTasks } from "@/shared/local-intel/organic";
import { analyzeReviews, reviewTasks } from "@/shared/local-intel/reviews";
import type { Finding } from "@/shared/local-seo-audit/types";
import type { TaskDraft, TaskSource } from "@/shared/seo-tasks/types";
import { localIntelQuery } from "./useLocalIntel";
import { localSetupQuery } from "./useLocalSetup";
import { useProfileFindings } from "./useProfile";

const REVIEWS_STALE_MS = 5 * 60 * 1000;
const MAX_REVIEW_TERMS = 8;

type Options = { projectId: string; trackerId: string };

/**
 * Everything beyond the map checks: what the team has told us, the reviews on
 * the profile, the local searches in Search Console and the website check.
 * Each part that was read in full contributes its tasks and its source, so a
 * task is only closed by a read that actually covered it.
 */
export function useLocalExtras({ projectId, trackerId }: Options) {
  const intelQuery = useQuery(localIntelQuery(projectId, trackerId));
  const setupQuery = useQuery(localSetupQuery(projectId, trackerId));
  const profile = useProfileFindings(projectId, trackerId);
  const plan = useQuery(seoPlanQuery(projectId));
  const reviewsQuery = useQuery({
    queryKey: ["localSeo", projectId, "gbp", trackerId, "reviews"],
    queryFn: () => getGbpReviews({ data: { projectId, trackerId } }),
    enabled: profile.linked,
    retry: false,
    staleTime: REVIEWS_STALE_MS,
  });
  const [site, setSite] = useState<{
    website: string;
    findings: Finding[];
  } | null>(null);
  const siteCheck = useMutation({
    mutationFn: (website: string | undefined) =>
      checkLocalWebsite({ data: { projectId, trackerId, website } }),
    onSuccess: setSite,
  });

  const tracker = intelQuery.data?.intel?.tracker ?? null;
  const setup = setupQuery.data ?? null;
  const location = profile.overview.data?.location ?? null;
  const category =
    setup?.settings.businessType ?? location?.primaryCategory?.name ?? null;
  const website =
    setup?.settings.website ?? site?.website ?? location?.website ?? null;
  const keywords = setup?.keywords;

  const places = useMemo(() => {
    const chosen = setup?.settings.serviceAreas ?? [];
    return chosen.length > 0
      ? chosen
      : placesFromAddress(tracker?.address ?? location?.address ?? null);
  }, [setup, tracker, location]);

  const truth = useMemo<Nap | null>(
    () =>
      tracker
        ? {
            name: tracker.title,
            address: tracker.address ?? location?.address ?? null,
            phone: setup?.settings.phone ?? location?.phone ?? null,
          }
        : null,
    [tracker, location, setup],
  );

  const reviewStats = useMemo(() => {
    if (!reviewsQuery.data) return null;
    const terms = [category ?? "", ...places, ...(keywords ?? [])]
      .filter(Boolean)
      .slice(0, MAX_REVIEW_TERMS);
    return analyzeReviews({
      reviews: reviewsQuery.data.reviews,
      terms,
      now: new Date(),
    });
  }, [reviewsQuery.data, category, places, keywords]);

  const gscRows = useMemo(
    () =>
      plan.data?.gsc.status.state === "ok"
        ? toRows(plan.data.gsc.current)
        : null,
    [plan.data],
  );
  const organic = useMemo(
    () => (gscRows ? findLocalQueries(gscRows, places) : null),
    [gscRows, places],
  );

  const { drafts, sources } = useMemo(() => {
    const scope = { trackerId, label: null, website };
    const out: TaskDraft[] = [];
    const read: TaskSource[] = [];
    if (reviewStats) {
      out.push(...reviewTasks(scope, reviewStats));
      read.push("reviews");
    }
    if (truth && setup) {
      out.push(
        ...citationTasks({
          scope,
          truth,
          citations: setup.citations,
          businessType: category,
        }),
      );
      read.push("setup");
    }
    if (organic) {
      out.push(...organicTasks(scope, organic, places));
      read.push("organic");
    }
    return { drafts: out, sources: read };
  }, [
    trackerId,
    website,
    reviewStats,
    truth,
    setup,
    category,
    organic,
    places,
  ]);

  return {
    tracker,
    setup,
    location,
    category,
    website,
    places,
    truth,
    profile,
    reviewsQuery,
    reviewStats,
    plan,
    organic,
    site,
    siteCheck,
    drafts,
    sources,
    siteFindings: site?.findings ?? null,
  };
}

export type LocalExtras = ReturnType<typeof useLocalExtras>;
