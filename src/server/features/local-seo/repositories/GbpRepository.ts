import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { account, gbpLinks } from "@/db/schema";
import { GBP_OAUTH_PROVIDER_ID } from "@/shared/gbp";

type LinkInput = typeof gbpLinks.$inferInsert;

/** The user's Business Profile grant, if they've connected one. */
async function getGrant(userId: string) {
  const [row] = await db
    .select({ accountId: account.accountId })
    .from(account)
    .where(
      and(
        eq(account.userId, userId),
        eq(account.providerId, GBP_OAUTH_PROVIDER_ID),
      ),
    )
    .limit(1);
  return row ?? null;
}

async function getLink(projectId: string, trackerId: string) {
  const [row] = await db
    .select()
    .from(gbpLinks)
    .where(
      and(eq(gbpLinks.projectId, projectId), eq(gbpLinks.trackerId, trackerId)),
    )
    .limit(1);
  return row ?? null;
}

async function listLinks(projectId: string) {
  return db.select().from(gbpLinks).where(eq(gbpLinks.projectId, projectId));
}

/** Every project that has a tracked profile linked, once each. */
async function listLinkedProjectIds() {
  const rows = await db
    .selectDistinct({ projectId: gbpLinks.projectId })
    .from(gbpLinks);
  return rows.map((r) => r.projectId);
}

async function saveLink(link: LinkInput) {
  await db.delete(gbpLinks).where(eq(gbpLinks.trackerId, link.trackerId));
  await db.insert(gbpLinks).values(link);
}

async function deleteLink(projectId: string, trackerId: string) {
  await db
    .delete(gbpLinks)
    .where(
      and(eq(gbpLinks.projectId, projectId), eq(gbpLinks.trackerId, trackerId)),
    );
}

export const GbpRepository = {
  listLinkedProjectIds,
  getGrant,
  getLink,
  listLinks,
  saveLink,
  deleteLink,
};
