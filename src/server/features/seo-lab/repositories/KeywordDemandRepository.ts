import { and, desc, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { keywordMetrics } from "@/db/schema";

// Keywords the project has already researched, with their monthly searches.
const MAX_KEYWORDS = 500;

async function listWithVolume(projectId: string) {
  return db
    .select({
      keyword: keywordMetrics.keyword,
      volume: keywordMetrics.searchVolume,
      difficulty: keywordMetrics.keywordDifficulty,
      cpc: keywordMetrics.cpc,
      intent: keywordMetrics.intent,
    })
    .from(keywordMetrics)
    .where(
      and(
        eq(keywordMetrics.projectId, projectId),
        gt(keywordMetrics.searchVolume, 0),
      ),
    )
    .orderBy(desc(keywordMetrics.searchVolume))
    .limit(MAX_KEYWORDS);
}

export const KeywordDemandRepository = { listWithVolume };
