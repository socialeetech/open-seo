import { useQuery } from "@tanstack/react-query";
import { getGbpOverview, getGbpStatus } from "@/serverFunctions/gbp";
import type { Finding } from "@/shared/local-seo-audit/types";

/**
 * The profile review's findings, if a Business Profile is linked and Google
 * answers. Null when it isn't, so its tasks are never closed on a failed read.
 */
export function useProfileFindings(projectId: string, trackerId: string) {
  const status = useQuery({
    queryKey: ["localSeo", projectId, "gbp", trackerId, "status"],
    queryFn: () => getGbpStatus({ data: { projectId, trackerId } }),
  });
  const linked = !!status.data?.link;
  const overview = useQuery({
    queryKey: ["localSeo", projectId, "gbp", trackerId, "overview"],
    queryFn: () => getGbpOverview({ data: { projectId, trackerId } }),
    enabled: linked,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
  const findings: Finding[] | null = overview.data?.findings ?? null;
  return { status, overview, findings, linked };
}
