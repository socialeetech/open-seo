import { queryOptions } from "@tanstack/react-query";
import {
  getAeoReadiness,
  getEditImpact,
  getContentGapData,
  getSeoPlan,
  getLinkMap,
  getExperimentReadout,
  getExperimentSegments,
  getConversionOpportunities,
  getHistoryStatus,
  getWordpressStatus,
  getKeyEventActivity,
  getPageInsights,
  getPageJourney,
  getPageTraffic,
  listPageInsights,
  listChanges,
  listExperiments,
} from "@/serverFunctions/seoLab";
import { getContentIdeas } from "@/serverFunctions/contentIdeas";
import { getSeoTaskInputs, listSeoTasks } from "@/serverFunctions/seoTasks";

export const changesQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["seoLab", "changes", projectId],
    queryFn: () => listChanges({ data: { projectId } }),
  });

export const experimentsQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["seoLab", "experiments", projectId],
    queryFn: () => listExperiments({ data: { projectId } }),
  });

export const readoutQuery = (projectId: string, experimentId: string) =>
  queryOptions({
    queryKey: ["seoLab", "readout", projectId, experimentId],
    queryFn: () => getExperimentReadout({ data: { projectId, experimentId } }),
    // Reads stored history; fetched when the person opens it.
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

export const segmentsQuery = (projectId: string, experimentId: string) =>
  queryOptions({
    queryKey: ["seoLab", "segments", projectId, experimentId],
    queryFn: () => getExperimentSegments({ data: { projectId, experimentId } }),
    staleTime: 10 * 60 * 1000,
    retry: false,
  });

export const opportunitiesQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["seoLab", "opportunities", projectId],
    queryFn: () => getConversionOpportunities({ data: { projectId } }),
    staleTime: 10 * 60 * 1000,
    retry: false,
  });

export const historyStatusQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["seoLab", "history", projectId],
    queryFn: () => getHistoryStatus({ data: { projectId } }),
    staleTime: 60 * 1000,
  });

export const keyEventActivityQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["seoLab", "keyEvents", projectId],
    queryFn: () => getKeyEventActivity({ data: { projectId } }),
    staleTime: 10 * 60 * 1000,
    retry: false,
  });

export const wordpressStatusQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["seoLab", "wordpress", projectId],
    queryFn: () => getWordpressStatus({ data: { projectId } }),
  });

export const pageListQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["seoLab", "pages", projectId],
    queryFn: () => listPageInsights({ data: { projectId } }),
    // Reads Search Console and GA4 once for the whole site.
    staleTime: 10 * 60 * 1000,
    retry: false,
  });

export const pageDetailQuery = (projectId: string, url: string) =>
  queryOptions({
    queryKey: ["seoLab", "page", projectId, url],
    queryFn: () => getPageInsights({ data: { projectId, url } }),
    staleTime: 10 * 60 * 1000,
    retry: false,
  });

export const pageTrafficQuery = (
  projectId: string,
  url: string,
  days: 28 | 90,
) =>
  queryOptions({
    queryKey: ["seoLab", "pageTraffic", projectId, url, days],
    queryFn: () => getPageTraffic({ data: { projectId, url, days } }),
    staleTime: 10 * 60 * 1000,
    retry: false,
  });

export const pageJourneyQuery = (
  projectId: string,
  url: string,
  days: 28 | 90,
) =>
  queryOptions({
    queryKey: ["seoLab", "pageJourney", projectId, url, days],
    queryFn: () => getPageJourney({ data: { projectId, url, days } }),
    staleTime: 10 * 60 * 1000,
    retry: false,
  });

export const editImpactQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["seoLab", "editImpact", projectId],
    queryFn: () => getEditImpact({ data: { projectId } }),
    // Two Search Console calls per edit day.
    staleTime: 10 * 60 * 1000,
    retry: false,
  });

// Both read every page of the site from WordPress, so keep the answer a while.
export const linkMapQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["seoLab", "linkMap", projectId],
    queryFn: () => getLinkMap({ data: { projectId } }),
    staleTime: 10 * 60 * 1000,
    retry: false,
  });

export const aeoQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["seoLab", "aeo", projectId],
    queryFn: () => getAeoReadiness({ data: { projectId } }),
    staleTime: 10 * 60 * 1000,
    retry: false,
  });

export const contentGapsQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["seoLab", "contentGaps", projectId],
    queryFn: () => getContentGapData({ data: { projectId } }),
    staleTime: 10 * 60 * 1000,
    retry: false,
  });

export const seoPlanQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["seoLab", "seoPlan", projectId],
    queryFn: () => getSeoPlan({ data: { projectId } }),
    staleTime: 10 * 60 * 1000,
    retry: false,
  });

export const seoTaskInputsQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["seoLab", "seoTaskInputs", projectId],
    queryFn: () => getSeoTaskInputs({ data: { projectId } }),
    staleTime: 10 * 60 * 1000,
    retry: false,
  });

export const seoTasksQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["seoLab", "seoTasks", projectId],
    queryFn: () => listSeoTasks({ data: { projectId } }),
    retry: false,
  });

export const contentIdeasQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["seoLab", "contentIdeas", projectId],
    queryFn: () => getContentIdeas({ data: { projectId } }),
    staleTime: 60 * 1000,
    retry: false,
  });
