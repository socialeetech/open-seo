import { queryOptions } from "@tanstack/react-query";
import {
  getDashboardMonthlyGa4Extras,
  getDashboardMonthlyGbpPage,
  getDashboardMonthlyOther,
  getDashboardMonthlySearch,
  getDashboardTrends,
  getDashboardWork,
  getProjectGoogleHealth,
} from "@/serverFunctions/dashboardInsights";

export type MonthsBack = 4 | 6 | 12;

export const monthlySearchQuery = (projectId: string, months: MonthsBack = 4) =>
  queryOptions({
    queryKey: ["dashMonthlySearch", projectId, months],
    queryFn: () => getDashboardMonthlySearch({ data: { projectId, months } }),
    staleTime: 15 * 60_000,
    retry: false,
  });

export const monthlyGa4ExtrasQuery = (
  projectId: string,
  months: MonthsBack = 4,
) =>
  queryOptions({
    queryKey: ["dashMonthlyGa4Extras", projectId, months],
    queryFn: () =>
      getDashboardMonthlyGa4Extras({ data: { projectId, months } }),
    staleTime: 15 * 60_000,
  });

/** Stores beyond the first few, a page at a time. */
export const monthlyGbpPageQuery = (
  projectId: string,
  months: MonthsBack,
  page: number,
) =>
  queryOptions({
    queryKey: ["dashMonthlyGbpPage", projectId, months, page],
    queryFn: () =>
      getDashboardMonthlyGbpPage({ data: { projectId, months, page } }),
    staleTime: 15 * 60_000,
  });

export const monthlyOtherQuery = (projectId: string, months: MonthsBack = 4) =>
  queryOptions({
    queryKey: ["dashMonthlyOther", projectId, months],
    queryFn: () => getDashboardMonthlyOther({ data: { projectId, months } }),
    staleTime: 15 * 60_000,
    retry: false,
  });

export const trendsQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["dashTrends", projectId],
    queryFn: () => getDashboardTrends({ data: { projectId } }),
    staleTime: 15 * 60_000,
    retry: false,
  });

export const workQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["dashWork", projectId],
    queryFn: () => getDashboardWork({ data: { projectId } }),
    staleTime: 2 * 60_000,
    retry: false,
  });

export const googleHealthQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["dashGoogleHealth", projectId],
    queryFn: () => getProjectGoogleHealth({ data: { projectId } }),
    staleTime: 5 * 60_000,
  });
