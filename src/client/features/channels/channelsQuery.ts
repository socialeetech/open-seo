import { queryOptions } from "@tanstack/react-query";
import { getChannels } from "@/serverFunctions/channels";

export const channelsQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["channels", projectId],
    queryFn: () => getChannels({ data: { projectId } }),
    staleTime: 60_000,
    retry: false,
  });

export const monthLabel = (month: string) =>
  new Date(`${month}-01T00:00:00.000Z`).toLocaleDateString("en-IN", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
