import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { consolidate } from "@/shared/dashboard/consolidate";
import {
  monthlyGa4ExtrasQuery,
  monthlyOtherQuery,
  monthlySearchQuery,
  type MonthsBack,
} from "./insightsQueries";

/**
 * The monthly rows from both halves (Search Console, then everything else),
 * added up by family so each number appears once however many properties or
 * sources feed it.
 */
export function useMonthly(projectId: string, months: MonthsBack = 4) {
  const search = useQuery(monthlySearchQuery(projectId, months));
  const other = useQuery(monthlyOtherQuery(projectId, months));
  const extras = useQuery(monthlyGa4ExtrasQuery(projectId, months));
  const rows = useMemo(
    () =>
      consolidate([
        ...(search.data?.rows ?? []),
        ...(other.data?.rows ?? []),
        ...(extras.data?.rows ?? []),
      ]),
    [search.data, other.data, extras.data],
  );
  return {
    rows,
    propertiesRead: search.data?.propertiesRead ?? 0,
    propertiesTotal: search.data?.propertiesTotal ?? 0,
    loading: search.isPending || other.isPending,
    failed: search.isError && other.isError,
  };
}
