import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { localRankScans } from "@/db/schema";
import { AppError } from "@/server/lib/errors";
import { LocalSeoRepository as repo } from "@/server/features/local-seo/repositories/LocalSeoRepository";
import { LocalAuditRepository } from "@/server/features/local-seo/repositories/localAuditQueries";
import { LocalIntelRepository } from "@/server/features/local-seo/repositories/localIntelQueries";
import { LocalScanStatus } from "@/shared/local-seo";
import { assembleIntel, pickScans } from "@/shared/local-intel/assemble";
import { diagnose } from "@/shared/local-intel/diagnose";
import { localBaseline } from "@/shared/local-intel/impact";
import { trackerOfKey } from "@/shared/local-intel/taskKit";
import { checkTrend } from "@/shared/local-intel/visibility";
import type { ExistingTask } from "@/shared/seo-tasks/sync";
import type {
  LocalBaseline,
  StoredTask,
  TaskDraft,
} from "@/shared/seo-tasks/types";

// Everything the Local Intelligence screens read comes from scans that were
// already saved, so opening the page costs no API calls. The analysis runs in
// the browser. This side only loads the rows, compactly, and keeps the tasks.

const MAX_KEYWORDS = 10;
const SCANS_PER_KEYWORD = 6;
const USABLE = new Set<string>([
  LocalScanStatus.Completed,
  LocalScanStatus.Partial,
]);
const ACTIVE = new Set<string>([
  LocalScanStatus.Queued,
  LocalScanStatus.Running,
]);

async function requireTracker(projectId: string, trackerId: string) {
  const tracker = await repo.getTracker(projectId, trackerId);
  if (!tracker)
    throw new AppError(
      "VALIDATION_ERROR",
      "Local SEO tracker not found in this project.",
    );
  return tracker;
}

async function getIntel(projectId: string, trackerId: string) {
  const tracker = await requireTracker(projectId, trackerId);
  const [allKeywords, checks] = await Promise.all([
    repo.getKeywords(trackerId),
    repo.listChecks(projectId, trackerId),
  ]);
  const keywords = allKeywords.slice(0, MAX_KEYWORDS);
  const names = new Map(keywords.map((k) => [k.id, k.keyword]));
  const scans = await repo.listScans(
    projectId,
    trackerId,
    checks.map((c) => c.id),
  );
  const usable = scans.flatMap((s) => {
    const keyword = names.get(s.keywordId);
    return keyword && USABLE.has(s.status)
      ? [{ id: s.id, checkId: s.checkId, keyword, at: s.createdAt }]
      : [];
  });
  const picked = pickScans(usable, SCANS_PER_KEYWORD);
  const [points, businesses, cells] = await Promise.all([
    LocalAuditRepository.getPoints(projectId, picked.keep),
    LocalIntelRepository.getBusinesses(projectId, [
      ...picked.latest,
      ...picked.earlier,
    ]),
    LocalIntelRepository.getCells(projectId, picked.latest),
  ]);
  const wanted = new Set([...picked.keep, ...picked.earlier]);
  return {
    intel: assembleIntel({
      tracker: {
        id: tracker.id,
        title: tracker.title,
        address: tracker.address,
        cid: tracker.cid,
        placeId: tracker.placeId,
        gridSize: tracker.gridSize,
      },
      scans: usable.filter((s) => wanted.has(s.id)),
      points,
      latestIds: picked.latest,
      earlierIds: picked.earlier,
      businesses,
      cells,
    }),
    keywords: keywords.map((k) => k.keyword),
    checkRunning: checks.some((c) => ACTIVE.has(c.status)),
    checks: checks.map((c) => ({
      id: c.id,
      status: c.status,
      createdAt: c.createdAt,
    })),
  };
}

/** Where a project's locations stand, for the picker at the top of the page. */
async function listLocations(projectId: string) {
  const trackers = await repo.listTrackers(projectId);
  return trackers.map((t) => ({
    id: t.id,
    title: t.title,
    address: t.address,
    gridSize: t.gridSize,
  }));
}

async function latestScanAt(projectId: string, trackerId: string) {
  const [row] = await db
    .select({ at: localRankScans.createdAt })
    .from(localRankScans)
    .where(
      and(
        eq(localRankScans.projectId, projectId),
        eq(localRankScans.trackerId, trackerId),
        inArray(localRankScans.status, [
          LocalScanStatus.Completed,
          LocalScanStatus.Partial,
        ]),
      ),
    )
    .orderBy(desc(localRankScans.createdAt))
    .limit(1);
  return row?.at ?? null;
}

/**
 * What a local task sync may touch. It's held to one location's keys, and a
 * map-derived task that's marked done is only reopened by a scan taken after
 * it was done: the same old scan will "still show the problem" forever, which
 * says nothing about whether the fix worked.
 */
async function syncScope(
  projectId: string,
  trackerId: string,
  drafts: TaskDraft[],
) {
  await requireTracker(projectId, trackerId);
  const keyPrefix = `local:${trackerId}:`;
  const stray = drafts.find(
    (d) => !d.key.startsWith(keyPrefix) || d.category !== "local",
  );
  if (stray)
    throw new AppError(
      "VALIDATION_ERROR",
      "A task doesn't belong to this location.",
    );
  const scanAt = await latestScanAt(projectId, trackerId);
  return {
    keyPrefix,
    canReopen: (task: ExistingTask) =>
      task.source !== "local" ||
      (scanAt !== null && task.doneAt !== null && scanAt > task.doneAt),
  };
}

/** The map numbers to remember when a local task is marked done. */
async function baselineFor(
  projectId: string,
  task: StoredTask,
): Promise<LocalBaseline | null> {
  const trackerId = trackerOfKey(task.key);
  if (task.category !== "local" || !trackerId) return null;
  const { intel } = await getIntel(projectId, trackerId);
  return localBaseline({
    trackerId,
    keyword: task.query,
    diagnoses: diagnose(intel.tracker, intel),
    trend: checkTrend(intel.scans, intel.tracker.gridSize),
  });
}

export const LocalIntelService = {
  getIntel,
  listLocations,
  syncScope,
  baselineFor,
};
