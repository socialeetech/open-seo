import { useMemo } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { getLocalTotals } from "@/serverFunctions/localTotals";
import { addTotals, EMPTY_TOTALS } from "@/shared/gbp/totals";

const query = (projectId: string, page: number) => ({
  queryKey: ["localTotals", projectId, page],
  queryFn: () => getLocalTotals({ data: { projectId, page } }),
  staleTime: 30 * 60_000,
  retry: false,
});

/** Every linked profile added up. The server reads a page of stores at a time,
 *  so a brand with hundreds of them is counted in full, page by page. */
export function useLocalTotals(projectId: string) {
  const first = useQuery(query(projectId, 0));
  const pages = first.data?.pages ?? 1;
  const rest = useQueries({
    queries: Array.from({ length: Math.max(0, pages - 1) }, (_, i) =>
      query(projectId, i + 1),
    ),
  });
  const restKey = rest.map((q) => q.dataUpdatedAt).join(",");
  const merged = useMemo(() => {
    const parts = [first.data, ...rest.map((q) => q.data)].filter(
      (part) => part !== undefined,
    );
    const profiles = parts.flatMap((part) => part.profiles);
    let current = EMPTY_TOTALS;
    let previous = EMPTY_TOTALS;
    for (const part of parts) {
      if (!part.combined) continue;
      current = addTotals(current, part.combined.current);
      previous = addTotals(previous, part.combined.previous);
    }
    return {
      profiles,
      combined: first.data?.combined ? { current, previous } : null,
    };
    // `rest` is rebuilt each render, so the memo keys on when its pages changed.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [first.data, restKey]);
  return {
    ...merged,
    total: first.data?.total ?? 0,
    loaded: 1 + rest.filter((q) => q.data).length,
    pages,
    isError: first.isError,
    isPending: first.isPending,
    complete: !first.isPending && rest.every((q) => !q.isPending),
  };
}
