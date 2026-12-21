import { WordpressRepository } from "@/server/features/seo-lab/repositories/WordpressRepository";
import {
  changeDayFromModified,
  countWords,
  describePageChange,
  htmlToText,
  isFreshlyPublished,
  normalizeSiteUrl,
  sha256Hex,
  type PageSnapshot,
} from "@/server/features/seo-lab/services/wordpressDiff";
import { shiftDay } from "@/server/features/seo-lab/services/experimentReadout";
import {
  extractPageDetails,
  yoastHeadSchema,
} from "@/server/features/seo-lab/services/pageDetails";
import { IndexNowService } from "@/server/features/indexnow/services/IndexNowService";
import { readSite } from "@/server/features/seo-lab/services/siteContent";
import { type WpItem } from "@/server/features/seo-lab/services/wordpressApi";
import { AppError } from "@/server/lib/errors";

// Reads a WordPress site's public REST API and logs edits into the change log.
// Only published content is public, so drafts never appear. No password is
// needed or stored. Plugin, theme and settings changes aren't visible this
// way; those stay manual entries.

const MAX_ITEMS_PER_RUN = 300;
// A scheduled tick shares its Worker with everything else it does, so it reads
// a small stretch and leaves the rest to the next tick.
const CATCH_UP_PAGES = 40;
// A request through the web proxy is cut off near 100 seconds; stop well before.
const READ_TIME_LIMIT_MS = 45_000;
// Re-read a day back: WordPress filters "modified after" in its own time zone.
const OVERLAP_DAYS = 1;
// One IndexNow request per run; a bigger burst is a site-wide change, which
// the engines would crawl on their own.
const MAX_INDEXNOW_URLS = 100;

async function snapshotOf(item: WpItem): Promise<PageSnapshot> {
  const text = htmlToText(item.content?.rendered ?? "");
  return {
    title: htmlToText(item.title?.rendered ?? "") || item.link,
    wordCount: countWords(text),
    contentHash: await sha256Hex(text),
    metaTitle: item.yoast_head_json?.title ?? null,
    metaDescription: item.yoast_head_json?.description ?? null,
  };
}

function detailsOf(item: WpItem): string {
  const yoast = yoastHeadSchema.safeParse(item.yoast_head_json);
  return JSON.stringify(
    extractPageDetails({
      html: item.content?.rendered ?? "",
      pageUrl: item.link,
      publishedAt: item.date,
      yoast: yoast.success ? yoast.data : undefined,
    }),
  );
}

async function syncProject(projectId: string, budget = MAX_ITEMS_PER_RUN) {
  const source = await WordpressRepository.getSource(projectId);
  if (!source) {
    throw new AppError("NOT_FOUND", "No WordPress site is connected yet.");
  }
  const baseline = source.lastSyncedAt === null;
  // Pages read before page details existed get one full re-read to fill them
  // in. It records details only: those pages weren't edited, so it logs nothing.
  const backfill =
    !baseline &&
    (await WordpressRepository.countPagesWithoutDetails(projectId)) > 0;
  const since =
    baseline || backfill
      ? null
      : shiftDay(source.lastSyncedAt!.slice(0, 10), -OVERLAP_DAYS);

  let logged = 0;
  let seen = 0;
  const changedUrls: string[] = [];
  let capped = false;
  let unread = 0;
  try {
    const site = await readSite(source.siteUrl, {
      since,
      budget,
      knownIds: await WordpressRepository.listPageIds(projectId),
      timeLimitMs: READ_TIME_LIMIT_MS,
    });
    unread = site.unread;
    capped = site.capped;
    for (const { type, items } of site.groups) {
      seen += items.length;
      if (items.length === 0) continue;

      const previous = new Map(
        (
          await WordpressRepository.getPages(
            projectId,
            type,
            items.map((i) => i.id),
          )
        ).map((row) => [row.wpId, row]),
      );
      const pageRows = [];
      const changeRows = [];
      for (const item of items) {
        const prev = previous.get(item.id);
        const unchanged = prev?.modifiedAt === item.modified;
        if (unchanged && !(backfill && prev.details === null)) continue;
        const next = await snapshotOf(item);
        pageRows.push({
          projectId,
          wpType: type,
          wpId: item.id,
          url: item.link,
          modifiedAt: item.modified,
          details: detailsOf(item),
          ...next,
        });
        // The first read is a baseline: it records what's there without
        // pretending every page was edited today.
        // A page the site lists but we hadn't reached yet isn't an edit.
        const catchingUp =
          since !== null && !prev && item.modified.slice(0, 10) < since;
        if (baseline || unchanged || catchingUp) continue;
        changeRows.push({
          projectId,
          changeDate: changeDayFromModified(item.modified),
          url: item.link,
          summary: describePageChange(
            prev ?? null,
            next,
            isFreshlyPublished(item.date, item.modified),
          ),
          externalId: `wp:${type}:${item.id}:${item.modified}`,
        });
      }
      await WordpressRepository.upsertPages(pageRows);
      await WordpressRepository.insertWordpressChanges(changeRows);
      logged += changeRows.length;
      changedUrls.push(...changeRows.map((row) => row.url));
    }
  } catch (error) {
    await WordpressRepository.setSourceStatus(projectId, {
      lastError: error instanceof Error ? error.message : "Sync failed.",
    });
    throw error;
  }
  await WordpressRepository.setSourceStatus(projectId, {
    lastSyncedAt: new Date().toISOString(),
    lastError: null,
    unreadPages: unread,
  });
  const indexnow = await pingIndexNow(projectId, changedUrls);
  return {
    baseline,
    pagesRead: seen,
    changesLogged: logged,
    capped,
    unread,
    indexnow,
  };
}

// Edited and new pages go to IndexNow right away. A failure here never fails
// the sync: the edits are already logged, and the ping is only a nudge.
async function pingIndexNow(projectId: string, urls: string[]) {
  if (urls.length === 0) return null;
  try {
    const result = await IndexNowService.pingChangedUrls(
      projectId,
      urls.slice(0, MAX_INDEXNOW_URLS),
    );
    if (result.state === "sent") {
      await WordpressRepository.markIndexNowSent(
        projectId,
        result.urls,
        new Date().toISOString(),
      );
    }
    return result.message;
  } catch (error) {
    console.warn("[indexnow] auto-ping failed:", projectId, error);
    return "IndexNow didn't respond.";
  }
}

async function connect(projectId: string, siteInput: string) {
  const siteUrl = normalizeSiteUrl(siteInput);
  if (!siteUrl) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Enter the site's public https address, like https://example.com.",
    );
  }
  await WordpressRepository.saveSource(projectId, siteUrl);
  return syncProject(projectId);
}

async function status(projectId: string) {
  const source = await WordpressRepository.getSource(projectId);
  if (!source) return null;
  return {
    siteUrl: source.siteUrl,
    lastSyncedAt: source.lastSyncedAt,
    lastError: source.lastError,
    unreadPages: source.unreadPages,
    pagesTracked: await WordpressRepository.countPages(projectId),
  };
}

// Daily, from the scheduled handler. One source's failure mustn't stop the next.
async function syncAllSources(limit = 3) {
  const sources = await WordpressRepository.listSources(limit);
  for (const source of sources) {
    try {
      await syncProject(source.projectId);
    } catch (error) {
      console.error("[cron] WordPress sync failed:", source.projectId, error);
    }
  }
}

// A big store is read in stretches. Each scheduled tick carries one source
// forward until nothing is left, then it goes back to the daily read.
async function catchUp() {
  const [source] = await WordpressRepository.listSourcesWithUnread(1);
  if (source) await syncProject(source.projectId, CATCH_UP_PAGES);
}

export const WordpressSyncService = {
  catchUp,
  connect,
  syncProject,
  status,
  disconnect: WordpressRepository.deleteSource,
  syncAllSources,
};
