import { queryOptions } from "@tanstack/react-query";
import {
  getEditImpact,
  getExperimentReadout,
  getWordpressStatus,
  getKeyEventActivity,
  getPageInsights,
  listPageInsights,
  listChanges,
  listExperiments,
} from "@/serverFunctions/seoLab";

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
    // Hits Search Console twice; fetched only when the person opens it.
    staleTime: 5 * 60 * 1000,
    retry: false,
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

export const editImpactQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["seoLab", "editImpact", projectId],
    queryFn: () => getEditImpact({ data: { projectId } }),
    // Two Search Console calls per edit day.
    staleTime: 10 * 60 * 1000,
    retry: false,
  });
