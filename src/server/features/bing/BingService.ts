import { eq } from "drizzle-orm";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { bingGet, hasBingKey } from "@/server/lib/bing-webmaster";
import { summarizeBing } from "@/shared/bing/summary";

async function getSummary(projectId: string, days: 7 | 28 | 90) {
  if (!(await hasBingKey())) return { connected: false as const };
  const rows = await db
    .select({ domain: projects.domain })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);
  const domain = rows[0]?.domain
    ?.replace(/^https?:\/\//, "")
    .replace(/\/$/, "");
  if (!domain) return { connected: true as const, summary: null };
  const siteUrl = `https://${domain}/`;
  const [traffic, queries, pages] = await Promise.all([
    bingGet("GetRankAndTrafficStats", siteUrl),
    bingGet("GetQueryStats", siteUrl),
    bingGet("GetPageStats", siteUrl),
  ]);
  return {
    connected: true as const,
    summary: summarizeBing({
      traffic,
      queries,
      pages,
      now: Date.now(),
      days,
    }),
  };
}

export const BingService = { getSummary };
