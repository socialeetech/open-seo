import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  decideSeoTask,
  updateSeoTaskDetails,
} from "@/serverFunctions/seoTasks";
import { seoTasksQuery } from "./seoLabQueries";

/** Who does a task, by when, and a person's yes or no to a proposed change. */
export function useTaskTeamwork(projectId: string) {
  const queryClient = useQueryClient();
  const onSuccess = () =>
    Promise.all([
      queryClient.invalidateQueries({
        queryKey: seoTasksQuery(projectId).queryKey,
      }),
      queryClient.invalidateQueries({
        queryKey: ["visibilityBrief", projectId],
      }),
    ]);
  const save = useMutation({
    mutationFn: (input: {
      id: string;
      assignee: string | null;
      dueDate: string | null;
    }) => updateSeoTaskDetails({ data: { projectId, ...input } }),
    onSuccess,
  });
  const decide = useMutation({
    mutationFn: (input: { id: string; approval: "approved" | "declined" }) =>
      decideSeoTask({ data: { projectId, ...input } }),
    onSuccess,
  });
  return { save, decide };
}

export type TaskTeamwork = ReturnType<typeof useTaskTeamwork>;
