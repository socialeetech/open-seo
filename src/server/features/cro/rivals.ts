import { sort, uniqueBy } from "remeda";
import {
  bareDomain,
  isPlatform,
} from "@/server/features/competitors/services/competitorOverlap";
import { CroRepository } from "@/server/features/cro/CroRepository";
import { readPage } from "@/server/features/cro/readPage";
import { RankTrackingRepository } from "@/server/features/rank-tracking/repositories/RankTrackingRepository";
import { AppError } from "@/server/lib/errors";
import { pageReadSchema, type PageRead } from "@/shared/cro/types";
import { pageKey } from "@/shared/page-key";

// The rival pages one of our pages is compared with.

const MAX_RIVALS = 5;

export async function requireDomain(projectId: string) {
  const domain = await CroRepository.getDomain(projectId);
  if (!domain)
    throw new AppError(
      "VALIDATION_ERROR",
      "Add the project's website first, in project settings.",
    );
  return domain;
}

/** The path of one of the project's own pages. */
export function pathOf(input: string, domain: string): string {
  const url = URL.parse(input, `https://${domain}`);
  if (!url || bareDomain(url.hostname) !== domain)
    throw new AppError(
      "VALIDATION_ERROR",
      `Enter a page on ${domain}, like /pricing.`,
    );
  return url.pathname;
}

function savedOffer(text: string | null): PageRead | null {
  if (!text) return null;
  try {
    return pageReadSchema.safeParse(JSON.parse(text)).data ?? null;
  } catch {
    return null;
  }
}

export async function getRivals(projectId: string, ownKey: string) {
  return (await CroRepository.listRivals(projectId, ownKey)).map((r) => ({
    id: r.id,
    url: r.url,
    error: r.error,
    readAt: r.readAt,
    offer: savedOffer(r.offer),
  }));
}

/** Pages that rank next to this one, from rank checks already paid for. */
export async function suggestRivals(
  projectId: string,
  domain: string,
  ownKey: string,
) {
  const configs = await RankTrackingRepository.getConfigsForProject(projectId);
  const rows = await RankTrackingRepository.getSerpResultsForConfigs(
    configs.map((c) => c.id),
  );
  const shared = new Set(
    rows
      .filter((r) => pageKey(r.url) === ownKey)
      .map((r) => r.trackingKeywordId),
  );
  return uniqueBy(
    sort(
      rows.filter(
        (r) =>
          shared.has(r.trackingKeywordId) &&
          !bareDomain(r.domain).endsWith(domain) &&
          !isPlatform(bareDomain(r.domain)),
      ),
      (a, b) => a.rank - b.rank,
    ),
    (r) => bareDomain(r.domain),
  )
    .slice(0, MAX_RIVALS)
    .map((r) => ({ url: r.url, title: r.title }));
}

/** Reads a rival's page and keeps what it offers next to ours. */
export async function addRivals(
  projectId: string,
  page: string,
  urls: string[],
) {
  const domain = await requireDomain(projectId);
  const ownPage = pageKey(pathOf(page, domain), domain) ?? "";
  const existing = await CroRepository.listRivals(projectId, ownPage);
  const all = new Set([...existing.map((r) => r.url), ...urls]);
  if (all.size > MAX_RIVALS)
    throw new AppError(
      "VALIDATION_ERROR",
      `A page can be compared with up to ${MAX_RIVALS} rival pages. Remove one first.`,
    );
  const read = await Promise.all(
    urls.map(async (url) => ({ url, result: await readPage(url) })),
  );
  for (const { url, result } of read)
    await CroRepository.saveRival({
      id: crypto.randomUUID(),
      projectId,
      ownPage,
      url,
      offer: result.ok ? JSON.stringify(result.read) : null,
      error: result.ok ? null : result.reason,
      readAt: new Date().toISOString(),
    });
  return getRivals(projectId, ownPage);
}
