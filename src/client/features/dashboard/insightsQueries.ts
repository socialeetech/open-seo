import { queryOptions } from "@tanstack/react-query";
import {
  getDashboardMonthlyOther,
  getDashboardMonthlySearch,
  getDashboardTrends,
  getDashboardWork,
} from "@/serverFunctions/dashboardInsights";

export type MonthsBack = 4 | 6 | 12;

export const monthlySearchQuery = (projectId: string, months: MonthsBack = 4) =>
  queryOptions({
    queryKey: ["dashMonthlySearch", projectId, months],
    queryFn: () => getDashboardMonthlySearch({ data: { projectId, months } }),
    staleTime: 15 * 60_000,
    retry: false,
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
