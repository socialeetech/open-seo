import { sort } from "remeda";
import { ContentIdeaRepository } from "@/server/features/content-ideas/repositories/ContentIdeaRepository";
import {
  buildIdeas,
  type ContentIdea,
  type IdeaSignal,
} from "@/shared/content-ideas/ideas";
import { fetchPaaTask } from "@/server/lib/dataforseo/paa";
import { postSerpTask } from "@/server/lib/dataforseo/serp";
import {
  fetchTrendsTask,
  postTrendsTask,
} from "@/server/lib/dataforseo/trends";

// A week's worth of checks, spread over the daily job and the Refresh button.
// A Workers Free request makes at most 50 outbound calls, so one run asks for
// a small batch and collects a small batch.
const WEEKLY_TRENDS_CAP = 100;
const WEEKLY_PAA_CAP = 30;
const TRENDS_PER_RUN = 15;
const PAA_PER_RUN = 5;
const COLLECT_PER_RUN = 25;
const WEEK_MS = 7 * 86_400_000;

type RefreshResult = {
  trendsRequested: number;
  paaRequested: number;
  requestedThisWeek: { trends: number; paa: number };
  caps: { trends: number; paa: number };
};

/** Ask DataForSEO for the next batch of keywords not checked this week. */
async function requestRefresh(projectId: string): Promise<RefreshResult> {
  const now = new Date();
  const since = new Date(now.getTime() - WEEK_MS).toISOString();
  const [seeds, existing, trendsDone, paaDone] = await Promise.all([
    ContentIdeaRepository.listSeeds(projectId),
    ContentIdeaRepository.listByProject(projectId),
    ContentIdeaRepository.countRequestedSince(projectId, "trends", since),
    ContentIdeaRepository.countRequestedSince(projectId, "paa", since),
  ]);
  const fresh = (keyword: string, source: "trends" | "paa") =>
    existing.some(
      (row) =>
        row.keyword.toLowerCase() === keyword.toLowerCase() &&
        row.source === source &&
        row.requestedAt >= since,
    );

  const trendsRoom = Math.max(
    0,
    Math.min(TRENDS_PER_RUN, WEEKLY_TRENDS_CAP - trendsDone),
  );
  const paaRoom = Math.max(0, Math.min(PAA_PER_RUN, WEEKLY_PAA_CAP - paaDone));
  let trendsRequested = 0;
  let paaRequested = 0;

  for (const seed of seeds) {
    if (trendsRequested >= trendsRoom) break;
    if (fresh(seed.keyword, "trends")) continue;
    try {
      const { taskId } = await postTrendsTask(seed);
      await ContentIdeaRepository.markRequested({
        projectId,
        keyword: seed.keyword,
        source: "trends",
        taskId,
        requestedAt: now.toISOString(),
      });
      trendsRequested += 1;
    } catch (error) {
      console.error("Trends task failed", seed.keyword, error);
      break;
    }
  }

  for (const seed of seeds) {
    if (paaRequested >= paaRoom) break;
    if (fresh(seed.keyword, "paa")) continue;
    try {
      const { data: taskId } = await postSerpTask({
        keyword: seed.keyword,
        locationCode: seed.locationCode,
        languageCode: seed.languageCode,
        depth: 10,
        finalUrls: true,
      });
      await ContentIdeaRepository.markRequested({
        projectId,
        keyword: seed.keyword,
        source: "paa",
        taskId,
        requestedAt: now.toISOString(),
      });
      paaRequested += 1;
    } catch (error) {
      console.error("People Also Ask task failed", seed.keyword, error);
      break;
    }
  }

  return {
    trendsRequested,
    paaRequested,
    requestedThisWeek: {
      trends: trendsDone + trendsRequested,
      paa: paaDone + paaRequested,
    },
    caps: { trends: WEEKLY_TRENDS_CAP, paa: WEEKLY_PAA_CAP },
  };
}

/** Collect any finished tasks. Free; safe to call on every page view. */
async function collectPending(projectId: string): Promise<number> {
  const pending = await ContentIdeaRepository.listPending(
    projectId,
    COLLECT_PER_RUN,
  );
  let collected = 0;
  for (const row of pending) {
    if (!row.taskId) {
      await ContentIdeaRepository.markFailed(row.id);
      continue;
    }
    try {
      const outcome =
        row.source === "trends"
          ? await fetchTrendsTask(row.taskId)
          : await fetchPaaTask(row.taskId);
      if (outcome.status === "pending") continue;
      if (outcome.status === "failed") {
        await ContentIdeaRepository.markFailed(row.id);
        continue;
      }
      const { status: _status, ...payload } = outcome;
      await ContentIdeaRepository.markDone({
        id: row.id,
        payload,
        collectedAt: new Date().toISOString(),
      });
      collected += 1;
    } catch (error) {
      console.error("Content idea collection failed", row.keyword, error);
    }
  }
  return collected;
}

async function getIdeas(projectId: string): Promise<{
  ideas: ContentIdea[];
  pending: number;
  lastCollectedAt: string | null;
  seedCount: number;
}> {
  const [rows, seeds] = await Promise.all([
    ContentIdeaRepository.listByProject(projectId),
    ContentIdeaRepository.listSeeds(projectId),
  ]);
  const signals: IdeaSignal[] = rows.flatMap((row) => {
    if (!row.collectedAt) return [];
    try {
      return [
        {
          keyword: row.keyword,
          source: row.source,
          payload: JSON.parse(row.payload) as unknown,
        },
      ];
    } catch {
      return [];
    }
  });
  const collected = rows.flatMap((row) =>
    row.collectedAt ? [row.collectedAt] : [],
  );
  return {
    ideas: buildIdeas(signals),
    pending: rows.filter((row) => row.status === "pending").length,
    lastCollectedAt: sort(collected, (a, b) => b.localeCompare(a))[0] ?? null,
    seedCount: seeds.length,
  };
}

/**
 * The daily cron. A Worker invocation has a small outbound-call budget, so the
 * days alternate: Monday, Wednesday and Friday ask for a batch (one project),
 * the other days only collect finished checks.
 */
async function runDaily(now: Date): Promise<void> {
  const askDay = [1, 3, 5].includes(now.getUTCDay());
  if (askDay) {
    const projectId = await ContentIdeaRepository.pickProjectToRefresh();
    if (projectId) await requestRefresh(projectId);
    return;
  }
  const projects = await ContentIdeaRepository.listProjectsWithPending(3);
  for (const projectId of projects) await collectPending(projectId);
}

export const ContentIdeasService = {
  requestRefresh,
  collectPending,
  getIdeas,
  runDaily,
};
