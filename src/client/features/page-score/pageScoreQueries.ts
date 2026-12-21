import { queryOptions } from "@tanstack/react-query";
import {
  getPageScore,
  getPageScoreSchedule,
  listPageScores,
} from "@/serverFunctions/pageScore";

export const pageScoresKey = (projectId: string) =>
  ["pageScores", projectId, "list"] as const;
export const pageScoreScheduleKey = (projectId: string) =>
  ["pageScores", projectId, "schedule"] as const;
export const pageScoreDetailKey = (projectId: string, url: string) =>
  ["pageScores", projectId, "detail", url] as const;

export const pageScoresQuery = (projectId: string) =>
  queryOptions({
    queryKey: pageScoresKey(projectId),
    queryFn: () => listPageScores({ data: { projectId } }),
    staleTime: 30 * 60_000,
    retry: false,
  });

export const pageScoreScheduleQuery = (projectId: string) =>
  queryOptions({
    queryKey: pageScoreScheduleKey(projectId),
    queryFn: () => getPageScoreSchedule({ data: { projectId } }),
    retry: false,
  });

export const pageScoreDetailQuery = (projectId: string, url: string) =>
  queryOptions({
    queryKey: pageScoreDetailKey(projectId, url),
    queryFn: () => getPageScore({ data: { projectId, url } }),
    staleTime: 5 * 60_000,
    retry: false,
  });

export function scoreTone(score: number): string {
  if (score >= 80) return "o-good";
  if (score >= 60) return "o-warn";
  return "o-bad";
}

/** The score as coloured text, for a table cell. */
export function scoreTextClass(score: number): string {
  if (score >= 80) return "font-medium text-[#15803d]";
  if (score >= 60) return "font-medium text-[#b45309]";
  return "font-medium text-[#dc2626]";
}
