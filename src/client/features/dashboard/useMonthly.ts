import { useMemo } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { consolidate } from "@/shared/dashboard/consolidate";
import type { MonthlyRow } from "@/shared/dashboard/monthly";
import {
  monthlyGa4ExtrasQuery,
  monthlyGbpPageQuery,
  monthlyOtherQuery,
  monthlySearchQuery,
  type MonthsBack,
} from "./insightsQueries";

function mergeGbpRows(results: { data?: { rows: MonthlyRow[] } }[]) {
  return results.flatMap((q) => q.data?.rows ?? []);
}

/**
 * The monthly rows from both halves (Search Console, then everything else),
 * added up by family so each number appears once however many properties or
 * sources feed it.
 */
export function useMonthly(projectId: string, months: MonthsBack = 4) {
  const search = useQuery(monthlySearchQuery(projectId, months));
  const other = useQuery(monthlyOtherQuery(projectId, months));
  const extras = useQuery(monthlyGa4ExtrasQuery(projectId, months));
  // Brands with many stores: the first page came with `other`, the rest follow.
  const gbpPages = Array.from(
    { length: Math.max(0, (other.data?.gbpPages ?? 1) - 1) },
    (_, i) => i + 1,
  );
  // `combine` keeps the merged rows stable until a page actually changes.
  const gbpRows = useQueries({
    queries: gbpPages.map((page) =>
      monthlyGbpPageQuery(projectId, months, page),
    ),
    combine: mergeGbpRows,
  });
  const rows = useMemo(
    () =>
      consolidate([
        ...(search.data?.rows ?? []),
        ...(other.data?.rows ?? []),
        ...(extras.data?.rows ?? []),
        ...gbpRows,
      ]),
    [search.data, other.data, extras.data, gbpRows],
  );
  return {
    rows,
    propertiesRead: search.data?.propertiesRead ?? 0,
    propertiesTotal: search.data?.propertiesTotal ?? 0,
    loading: search.isPending || other.isPending,
    failed: search.isError && other.isError,
  };
}
