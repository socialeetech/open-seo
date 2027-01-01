import { queryOptions } from "@tanstack/react-query";
import { getCroPage, getCroSite } from "@/serverFunctions/cro";

/** Turns an explained refusal back into an error, text and all. */
export function explained<T>(
  result: { ok: true; value: T } | { ok: false; message: string },
): T {
  if (!result.ok) throw new Error(result.message);
  return result.value;
}

export const croSiteQuery = (projectId: string) =>
  queryOptions({
    queryKey: ["cro", "site", projectId],
    queryFn: async () => explained(await getCroSite({ data: { projectId } })),
    staleTime: 10 * 60 * 1000,
    retry: false,
  });
export type Site = Awaited<
  ReturnType<NonNullable<ReturnType<typeof croSiteQuery>["queryFn"]>>
>;

export const croPageQuery = (
  projectId: string,
  page: string,
  adText: string | null,
) =>
  queryOptions({
    queryKey: ["cro", "page", projectId, page, adText],
    queryFn: async () =>
      explained(await getCroPage({ data: { projectId, page, adText } })),
    staleTime: 10 * 60 * 1000,
    retry: false,
  });
export type PageResult = Awaited<
  ReturnType<NonNullable<ReturnType<typeof croPageQuery>["queryFn"]>>
>;
