import { GscNotConnectedError } from "@/server/lib/gscErrors";
import { Ga4ReportError } from "@/server/lib/ga4Errors";
import { GscService } from "@/server/features/gsc/services/GscService";
import { Ga4ReportingService } from "@/server/features/ga4/services/Ga4ReportingService";
import { SeoLabRepository } from "@/server/features/seo-lab/repositories/SeoLabRepository";
import { WordpressRepository } from "@/server/features/seo-lab/repositories/WordpressRepository";
import { parseStoredDetails } from "@/server/features/seo-lab/services/pageDetails";
import {
  groupAiReferrals,
  groupGaPages,
  pageFlags,
} from "@/server/features/seo-lab/services/pageMetrics";
import { pageKey } from "@/shared/page-key";
import { AppError } from "@/server/lib/errors";

// The Pages view: every page WordPress has told us about, with its tags, what
// Search Console and GA4 say about it, and the changes logged against it. Each
// outside source is optional: a source that isn't connected (or fails) leaves
// its columns empty and says why, instead of taking the whole view down.

export type SourceStatus =
  | { state: "ok" }
  | { state: "not_connected" }
  | { state: "error"; message: string };

function statusOf(error: unknown): SourceStatus {
  if (
    error instanceof GscNotConnectedError ||
    (error instanceof Ga4ReportError && error.code === "ga4_not_connected")
  ) {
    return { state: "not_connected" };
  }
  return {
    state: "error",
    message:
      error instanceof Error ? error.message : "Couldn't read this source.",
  };
}

export async function settle<T>(
  read: () => Promise<T>,
): Promise<{ status: SourceStatus; value: T | null }> {
  try {
    return { status: { state: "ok" }, value: await read() };
  } catch (error) {
    return { status: statusOf(error), value: null };
  }
}

const gaPages = (projectId: string) =>
  Ga4ReportingService.runReport({
    projectId,
    kind: "page_performance",
    channel: "all",
    limit: 1000,
  }).then((report) => groupGaPages(report.rows));

const aiReferralPages = (projectId: string) =>
  Ga4ReportingService.runReport({
    projectId,
    kind: "ai_referrals",
    channel: "all",
    limit: 1000,
  }).then((report) => groupAiReferrals(report.rows));

async function listPages(projectId: string) {
  const [rows, gsc, ga, ai] = await Promise.all([
    WordpressRepository.listAllPages(projectId),
    settle(() =>
      GscService.getPerformance({
        projectId,
        dimensions: ["page"],
        dateRange: "last_28_days",
        rowLimit: 5000,
        dataState: "final",
      }),
    ),
    settle(() => gaPages(projectId)),
    settle(() => aiReferralPages(projectId)),
  ]);

  const gscByPage = new Map<
    string,
    { clicks: number; impressions: number; position: number | null }
  >();
  for (const row of gsc.value?.rows ?? []) {
    const key = row.keys?.[0] ? pageKey(row.keys[0]) : null;
    if (key === null) continue;
    gscByPage.set(key, {
      clicks: row.clicks,
      impressions: row.impressions,
      position: row.position ?? null,
    });
  }

  const pages = rows.map((row) => {
    const details = parseStoredDetails(row.details);
    const key = pageKey(row.url);
    return {
      url: row.url,
      type: row.wpType,
      title: row.title,
      metaTitle: row.metaTitle,
      metaDescription: row.metaDescription,
      wordCount: row.wordCount,
      modifiedAt: row.modifiedAt,
      details,
      flags: pageFlags({ ...row, details }),
      gsc: key ? (gscByPage.get(key) ?? null) : null,
      ga: key ? (ga.value?.get(key) ?? null) : null,
      aiReferrals: key ? (ai.value?.get(key) ?? null) : null,
      indexnowSentAt: row.indexnowSentAt,
    };
  });
  return {
    pages,
    sources: {
      searchConsole: gsc.status,
      analytics: ga.status,
      aiReferrals: ai.status,
    },
  };
}

async function getPage(projectId: string, url: string) {
  const row = await WordpressRepository.getPageByUrl(projectId, url);
  if (!row) {
    throw new AppError(
      "NOT_FOUND",
      "That page isn't in the WordPress snapshot.",
    );
  }
  const key = pageKey(row.url);
  const [keywords, ga, ai, changes] = await Promise.all([
    settle(() =>
      GscService.getPerformance({
        projectId,
        dimensions: ["query"],
        dateRange: "last_28_days",
        filters: [
          { dimension: "page", operator: "equals", expression: row.url },
        ],
        rowLimit: 100,
        dataState: "final",
      }),
    ),
    settle(() => gaPages(projectId)),
    settle(() => aiReferralPages(projectId)),
    SeoLabRepository.listChanges(projectId),
  ]);
  const details = parseStoredDetails(row.details);
  return {
    url: row.url,
    type: row.wpType,
    title: row.title,
    metaTitle: row.metaTitle,
    metaDescription: row.metaDescription,
    wordCount: row.wordCount,
    modifiedAt: row.modifiedAt,
    details,
    flags: pageFlags({ ...row, details }),
    keywords: {
      status: keywords.status,
      rows: (keywords.value?.rows ?? []).flatMap((r) =>
        r.keys?.[0]
          ? [
              {
                query: r.keys[0],
                clicks: r.clicks,
                impressions: r.impressions,
                ctr: r.ctr,
                position: r.position ?? null,
              },
            ]
          : [],
      ),
    },
    ga: {
      status: ga.status,
      totals: key ? (ga.value?.get(key) ?? null) : null,
    },
    aiReferrals: {
      status: ai.status,
      totals: key ? (ai.value?.get(key) ?? null) : null,
    },
    indexnowSentAt: row.indexnowSentAt,
    changes: changes.filter((c) => c.url !== null && pageKey(c.url) === key),
    siteWideChanges: changes.filter((c) => c.url === null).slice(0, 10),
  };
}

export const PageInsightsService = { listPages, getPage };
