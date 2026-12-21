import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  contentIdeaSignals,
  ga4Connections,
  gbpLinks,
  gscConnections,
  projectWordpressSources,
  rankTrackingConfigs,
  rankTrackingKeywords,
  savedKeywords,
} from "@/db/schema";

export const SETUP_ITEM_IDS = [
  "search_console",
  "analytics",
  "wordpress",
  "keywords",
  "local",
  "content_ideas",
] as const;
export type SetupItemId = (typeof SETUP_ITEM_IDS)[number];

export type SetupItem = {
  id: SetupItemId;
  done: boolean;
  /** A short fact about the finished item, e.g. a count. */
  note: string | null;
};

async function count(
  query: PromiseLike<Array<{ n: number | string }>>,
): Promise<number> {
  const rows = await query;
  return Number(rows[0]?.n ?? 0);
}

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

/**
 * What is connected on a project, in the order that makes later steps work:
 * data in (Search Console, Analytics, WordPress), keywords to watch, local, then
 * ideas. Counts only; nothing here calls out to Google.
 */
async function getStatus(projectId: string): Promise<SetupItem[]> {
  const [gsc, ga4, siteRows, tracked, saved, gbp, ideas] = await Promise.all([
    count(
      db
        .select({ n: sql<number>`count(*)` })
        .from(gscConnections)
        .where(eq(gscConnections.projectId, projectId)),
    ),
    count(
      db
        .select({ n: sql<number>`count(*)` })
        .from(ga4Connections)
        .where(eq(ga4Connections.projectId, projectId)),
    ),
    db
      .select({
        lastSyncedAt: projectWordpressSources.lastSyncedAt,
        lastError: projectWordpressSources.lastError,
        unreadPages: projectWordpressSources.unreadPages,
      })
      .from(projectWordpressSources)
      .where(eq(projectWordpressSources.projectId, projectId))
      .limit(1),
    count(
      db
        .select({ n: sql<number>`count(*)` })
        .from(rankTrackingKeywords)
        .innerJoin(
          rankTrackingConfigs,
          eq(rankTrackingKeywords.configId, rankTrackingConfigs.id),
        )
        .where(eq(rankTrackingConfigs.projectId, projectId)),
    ),
    count(
      db
        .select({ n: sql<number>`count(*)` })
        .from(savedKeywords)
        .where(eq(savedKeywords.projectId, projectId)),
    ),
    count(
      db
        .select({ n: sql<number>`count(*)` })
        .from(gbpLinks)
        .where(eq(gbpLinks.projectId, projectId)),
    ),
    count(
      db
        .select({ n: sql<number>`count(*)` })
        .from(contentIdeaSignals)
        .where(
          and(
            eq(contentIdeaSignals.projectId, projectId),
            eq(contentIdeaSignals.status, "done"),
          ),
        ),
    ),
  ]);
  // Saving the address isn't connecting: the site has to have been read.
  const site = siteRows[0];
  return [
    { id: "search_console", done: gsc > 0, note: null },
    { id: "analytics", done: ga4 > 0, note: null },
    {
      id: "wordpress",
      done: site !== undefined && site.lastSyncedAt !== null,
      note:
        site?.lastError ??
        (site && site.unreadPages > 0
          ? `${site.unreadPages} more pages still being read`
          : null),
    },
    {
      id: "keywords",
      done: tracked > 0,
      note:
        tracked > 0
          ? plural(tracked, "keyword tracked", "keywords tracked")
          : saved > 0
            ? plural(
                saved,
                "keyword saved, none tracked yet",
                "keywords saved, none tracked yet",
              )
            : null,
    },
    {
      id: "local",
      done: gbp > 0,
      note: gbp > 0 ? plural(gbp, "profile linked", "profiles linked") : null,
    },
    {
      id: "content_ideas",
      done: ideas > 0,
      note:
        ideas > 0 ? plural(ideas, "keyword checked", "keywords checked") : null,
    },
  ];
}

export const ProjectSetupService = { getStatus };
