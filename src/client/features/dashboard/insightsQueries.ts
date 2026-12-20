import { queryOptions } from "@tanstack/react-query";
import {
  getDashboardMonthlyOther,
  getDashboardMonthlySearch,
  getDashboardTrends,
  getDashboardWork,
} from "@/serverFunctions/dashboardInsights";

export const monthlySearchQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["dashMonthlySearch", projectId],
    queryFn: () => getDashboardMonthlySearch({ data: { projectId } }),
    staleTime: 15 * 60_000,
    retry: false,
  });

export const monthlyOtherQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["dashMonthlyOther", projectId],
    queryFn: () => getDashboardMonthlyOther({ data: { projectId } }),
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
