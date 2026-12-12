import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { projectContextQueryKey } from "@/client/features/projects/project-context/shared";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { updateProjectContext } from "@/serverFunctions/projectContext";

export const competitorsQueryKey = (projectId: string) =>
  ["competitors", projectId] as const;

/** Add or drop a competitor. They live in the project's shared memory, so
 *  Sam and the MCP tools see the same list. */
export function useCompetitorActions(projectId: string) {
  const queryClient = useQueryClient();
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({
        queryKey: competitorsQueryKey(projectId),
      }),
      queryClient.invalidateQueries({
        queryKey: ["keywordTopResults", projectId],
      }),
      queryClient.invalidateQueries({
        queryKey: projectContextQueryKey(projectId),
      }),
    ]);

  const add = useMutation({
    mutationFn: (domain: string) =>
      updateProjectContext({
        data: { projectId, updates: [{ addCompetitors: [{ domain }] }] },
      }),
    onSuccess: async (_result, domain) => {
      await refresh();
      toast.success(`${domain} added as a competitor`);
    },
    onError: (error) => toast.error(getStandardErrorMessage(error)),
  });
  const remove = useMutation({
    mutationFn: (domain: string) =>
      updateProjectContext({
        data: { projectId, updates: [{ removeCompetitors: [domain] }] },
      }),
    onSuccess: async (_result, domain) => {
      await refresh();
      toast.success(`${domain} removed`);
    },
    onError: (error) => toast.error(getStandardErrorMessage(error)),
  });
  return { add, remove };
}
