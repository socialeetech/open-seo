import { queryOptions } from "@tanstack/react-query";
import { getGrowth } from "@/serverFunctions/growth";

export const growthQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["growth", projectId],
    queryFn: () => getGrowth({ data: { projectId } }),
    staleTime: 10 * 60_000,
    retry: false,
  });
