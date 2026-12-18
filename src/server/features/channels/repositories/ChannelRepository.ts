import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { channelMetrics, channelProfiles } from "@/db/schema";
import type { ChannelId } from "@/shared/channels/channels";

async function profiles(projectId: string) {
  return db
    .select()
    .from(channelProfiles)
    .where(eq(channelProfiles.projectId, projectId));
}

async function metrics(projectId: string) {
  return db
    .select()
    .from(channelMetrics)
    .where(eq(channelMetrics.projectId, projectId));
}

async function saveProfile(row: typeof channelProfiles.$inferInsert) {
  await db
    .insert(channelProfiles)
    .values(row)
    .onConflictDoUpdate({
      target: [channelProfiles.projectId, channelProfiles.channel],
      set: {
        status: row.status,
        account: row.account,
        note: row.note,
        updatedAt: row.updatedAt,
      },
    });
}

async function saveMetric(row: typeof channelMetrics.$inferInsert) {
  await db
    .insert(channelMetrics)
    .values(row)
    .onConflictDoUpdate({
      target: [
        channelMetrics.projectId,
        channelMetrics.channel,
        channelMetrics.month,
      ],
      set: {
        views: row.views,
        clicks: row.clicks,
        items: row.items,
        issues: row.issues,
        updatedAt: row.updatedAt,
      },
    });
}

async function removeMetric(
  projectId: string,
  channel: ChannelId,
  month: string,
) {
  await db
    .delete(channelMetrics)
    .where(
      and(
        eq(channelMetrics.projectId, projectId),
        eq(channelMetrics.channel, channel),
        eq(channelMetrics.month, month),
      ),
    );
}

export const ChannelRepository = {
  profiles,
  metrics,
  saveProfile,
  saveMetric,
  removeMetric,
};
