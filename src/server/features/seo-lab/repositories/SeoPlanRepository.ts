import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { seoPlanSettings } from "@/db/schema";
import type { PlanSettings } from "@/shared/seo-plan/types";

const terms = z.array(z.string());

function parseTerms(raw: string): string[] {
  try {
    const parsed = terms.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

async function getSettings(projectId: string): Promise<PlanSettings> {
  const [row] = await db
    .select()
    .from(seoPlanSettings)
    .where(eq(seoPlanSettings.projectId, projectId))
    .limit(1);
  return {
    priorityTerms: row ? parseTerms(row.priorityTerms) : [],
    ignoreTerms: row ? parseTerms(row.ignoreTerms) : [],
  };
}

async function saveSettings(projectId: string, settings: PlanSettings) {
  const values = {
    projectId,
    priorityTerms: JSON.stringify(settings.priorityTerms),
    ignoreTerms: JSON.stringify(settings.ignoreTerms),
  };
  await db
    .insert(seoPlanSettings)
    .values(values)
    .onConflictDoUpdate({
      target: seoPlanSettings.projectId,
      set: {
        priorityTerms: values.priorityTerms,
        ignoreTerms: values.ignoreTerms,
        updatedAt: new Date().toISOString(),
      },
    });
}

export const SeoPlanRepository = { getSettings, saveSettings };
