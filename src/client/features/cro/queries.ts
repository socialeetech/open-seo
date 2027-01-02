import { queryOptions } from "@tanstack/react-query";
import { getCroOffer, getCroPage, getCroSite } from "@/serverFunctions/cro";

/** The filters, as they stand in the address. Left out means the default. */
export type CroSearch = {
  page?: string;
  visitors?: string;
  source?: string;
  days?: 90;
};

const viewOf = ({ visitors, source, days }: CroSearch) => ({
  audience: visitors ?? "people",
  source: source ?? null,
  days: days ?? (28 as const),
});

/** Turns an explained refusal back into an error, text and all. */
export function explained<T>(
  result: { ok: true; value: T } | { ok: false; message: string },
): T {
  if (!result.ok) throw new Error(result.message);
  return result.value;
}

/** Everything read for one project, whatever the filters. */
export const croSiteKey = (projectId: string) => ["cro", "site", projectId];

export const croSiteQuery = (projectId: string, search: CroSearch) => {
  const view = viewOf(search);
  return queryOptions({
    queryKey: [...croSiteKey(projectId), view],
    queryFn: async () =>
      explained(await getCroSite({ data: { projectId, view } })),
    staleTime: 10 * 60 * 1000,
    retry: false,
  });
};
export type Site = Awaited<
  ReturnType<NonNullable<ReturnType<typeof croSiteQuery>["queryFn"]>>
>;

export type ReadySite = Extract<Site, { ready: true }>;

export const croOfferQuery = (projectId: string, page: string) =>
  queryOptions({
    queryKey: ["cro", "offer", projectId, page],
    queryFn: () => getCroOffer({ data: { projectId, page } }),
    staleTime: 60 * 60 * 1000,
    retry: false,
  });

export const croPageQuery = (
  projectId: string,
  page: string,
  adText: string | null,
  search: CroSearch,
) => {
  const view = viewOf(search);
  return queryOptions({
    queryKey: ["cro", "page", projectId, page, adText, view],
    queryFn: async () =>
      explained(await getCroPage({ data: { projectId, page, adText, view } })),
    staleTime: 10 * 60 * 1000,
    retry: false,
  });
};
export type PageResult = Awaited<
  ReturnType<NonNullable<ReturnType<typeof croPageQuery>["queryFn"]>>
>;
