import { z } from "zod";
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
import { AppError } from "@/server/lib/errors";

// Reads a WordPress site's public REST API and logs edits into the change log.
// Only published content is public, so drafts never appear. No password is
// needed or stored. Plugin, theme and settings changes aren't visible this
// way; those stay manual entries.

const TYPES = ["posts", "pages", "product"] as const;
const PER_PAGE = 50;
const MAX_ITEMS_PER_RUN = 300;
const FETCH_TIMEOUT_MS = 15_000;
// Re-read a day back: WordPress filters "modified after" in its own time zone.
const OVERLAP_DAYS = 1;
// One IndexNow request per run; a bigger burst is a site-wide change, which
// the engines would crawl on their own.
const MAX_INDEXNOW_URLS = 100;

const wpItemSchema = z.object({
  id: z.number(),
  link: z.string(),
  date: z.string(),
  modified: z.string(),
  title: z.object({ rendered: z.string().optional() }).optional(),
  content: z.object({ rendered: z.string().optional() }).optional(),
  yoast_head_json: z
    .object({
      title: z.string().optional(),
      description: z.string().optional(),
    })
    .passthrough()
    .optional(),
});
type WpItem = z.infer<typeof wpItemSchema>;

type Fetched = { items: WpItem[]; capped: boolean };

async function fetchType(
  origin: string,
  type: (typeof TYPES)[number],
  since: string | null,
  budget: number,
): Promise<Fetched> {
  const items: WpItem[] = [];
  let capped = false;
  for (let page = 1; ; page++) {
    const params = new URLSearchParams({
      per_page: String(PER_PAGE),
      page: String(page),
      orderby: "modified",
      order: "desc",
      _fields: "id,link,date,modified,title,content,yoast_head_json",
    });
    if (since) params.set("modified_after", `${since}T00:00:00`);
    let response: Response;
    try {
      response = await fetch(`${origin}/wp-json/wp/v2/${type}?${params}`, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
    } catch {
      throw new AppError(
        "INTERNAL_ERROR",
        `Couldn't reach ${origin}. Check the address and that the site is up.`,
      );
    }
    // A site without this content type (no WooCommerce), or past the last page.
    if (response.status === 404 || response.status === 400) break;
    if (!response.ok) {
      throw new AppError(
        "INTERNAL_ERROR",
        `${origin} answered ${response.status} for ${type}. A security plugin may be blocking its public API.`,
      );
    }
    const body: unknown = await response.json();
    if (!Array.isArray(body)) break;
    for (const raw of body) {
      const parsed = wpItemSchema.safeParse(raw);
      if (parsed.success) items.push(parsed.data);
    }
    if (items.length >= budget) {
      capped = true;
      break;
    }
    if (body.length < PER_PAGE) break;
  }
  return { items: items.slice(0, budget), capped };
}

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

async function syncProject(projectId: string) {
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
  try {
    let budget = MAX_ITEMS_PER_RUN;
    for (const type of TYPES) {
      if (budget <= 0) {
        capped = true;
        break;
      }
      const fetched = await fetchType(source.siteUrl, type, since, budget);
      capped ||= fetched.capped;
      budget -= fetched.items.length;
      seen += fetched.items.length;
      if (fetched.items.length === 0) continue;

      const previous = new Map(
        (
          await WordpressRepository.getPages(
            projectId,
            type,
            fetched.items.map((i) => i.id),
          )
        ).map((row) => [row.wpId, row]),
      );
      const pageRows = [];
      const changeRows = [];
      for (const item of fetched.items) {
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
        if (baseline || unchanged) continue;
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
  });
  const indexnow = await pingIndexNow(projectId, changedUrls);
  return { baseline, pagesRead: seen, changesLogged: logged, capped, indexnow };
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

export const WordpressSyncService = {
  connect,
  syncProject,
  status,
  disconnect: WordpressRepository.deleteSource,
  syncAllSources,
};
