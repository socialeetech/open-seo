import { sort } from "remeda";
import { AppError } from "@/server/lib/errors";
import { RankTrackingRepository } from "@/server/features/rank-tracking/repositories/RankTrackingRepository";
import { Ga4ReportingService } from "@/server/features/ga4/services/Ga4ReportingService";
import { groupAiReferrals } from "@/server/features/seo-lab/services/pageMetrics";
import { ChatgptHubRepository } from "@/server/features/ai-numbers/repositories/ChatgptHubRepository";
import {
  isValidWeekStart,
  summarizeAiPresence,
  type AiPresence,
} from "@/shared/ai-numbers/aiNumbers";

const HUB_WEEKS = 12;

async function aiOverviewPresence(projectId: string): Promise<AiPresence> {
  const configs = await RankTrackingRepository.getConfigsForProject(projectId);
  const rows = (
    await Promise.all(
      configs.map((config) =>
        RankTrackingRepository.getLatestSnapshotsForKeywords(config.id),
      ),
    )
  ).flat();
  return summarizeAiPresence(rows);
}

async function aiVisits(projectId: string) {
  try {
    const report = await Ga4ReportingService.runReport({
      projectId,
      kind: "ai_referrals",
      channel: "all",
      limit: 1000,
    });
    const pages = groupAiReferrals(report.rows);
    const bySource = new Map<string, number>();
    let total = 0;
    for (const page of pages.values()) {
      total += page.sessions;
      for (const item of page.bySource) {
        bySource.set(
          item.source,
          (bySource.get(item.source) ?? 0) + item.sessions,
        );
      }
    }
    return {
      connected: true as const,
      total,
      sources: sort(
        [...bySource].map(([source, sessions]) => ({ source, sessions })),
        (a, b) => b.sessions - a.sessions,
      ),
    };
  } catch {
    return { connected: false as const };
  }
}

async function getNumbers(projectId: string) {
  const [presence, visits, hub] = await Promise.all([
    aiOverviewPresence(projectId).catch(() => null),
    aiVisits(projectId),
    ChatgptHubRepository.list(projectId, HUB_WEEKS),
  ]);
  return {
    presence,
    visits,
    hub: hub.map((row) => ({
      id: row.id,
      weekStart: row.weekStart,
      shown: row.shown,
      clicks: row.clicks,
    })),
  };
}

async function saveHubEntry(input: {
  projectId: string;
  weekStart: string;
  shown: number;
  clicks: number;
}) {
  if (!isValidWeekStart(input.weekStart)) {
    throw new AppError("VALIDATION_ERROR", "Pick the Monday of the week.");
  }
  await ChatgptHubRepository.upsert({
    id: crypto.randomUUID(),
    projectId: input.projectId,
    weekStart: input.weekStart,
    shown: input.shown,
    clicks: input.clicks,
    createdAt: new Date().toISOString(),
  });
}

async function removeHubEntry(projectId: string, id: string) {
  await ChatgptHubRepository.remove(projectId, id);
}

export const AiNumbersService = { getNumbers, saveHubEntry, removeHubEntry };
