import { PageScoreRepository } from "@/server/features/page-score/repositories/PageScoreRepository";
import { PageScoreScheduleRepository } from "@/server/features/page-score/repositories/PageScoreScheduleRepository";
import { PageSpeedService } from "@/server/features/pagespeed/services/PageSpeedService";
import { PageScoreService } from "@/server/features/page-score/services/PageScoreService";
import {
  cycleKey,
  cycleStart,
  nextCycleStart,
  parseFrequency,
  type ScoreFrequency,
} from "@/shared/gbp/scoreSchedule";

// Scoring reads only stored numbers, so a whole project is scored in one cron
// tick, once per round.

async function get(projectId: string) {
  const now = new Date();
  const row = await PageScoreScheduleRepository.get(projectId);
  const frequency = parseFrequency(row?.frequency);
  const key = cycleKey(frequency, now);
  const start = cycleStart(frequency, now);
  return {
    frequency,
    nextRun: nextCycleStart(frequency, now),
    roundDone: Boolean(row && key && row.cycleKey === key && row.done),
    // How many pages PageSpeed has tested this round; scores are taken again
    // when it has been through them all.
    speed: start
      ? await PageSpeedService.coverage(projectId, `${start}T00:00:00Z`)
      : null,
  };
}

async function set(projectId: string, frequency: ScoreFrequency) {
  const row = await PageScoreScheduleRepository.get(projectId);
  if (row && parseFrequency(row.frequency) === frequency) return;
  await PageScoreScheduleRepository.save({
    projectId,
    frequency,
    cycleKey: null,
    done: false,
  });
}

/** Scores now and counts it as this round's run. */
async function scoreNow(projectId: string) {
  const row = await PageScoreScheduleRepository.get(projectId);
  const frequency = parseFrequency(row?.frequency);
  const result = await PageScoreService.scoreProject(projectId);
  await PageScoreScheduleRepository.save({
    projectId,
    frequency,
    cycleKey: cycleKey(frequency, new Date()),
    done: true,
  });
  return result;
}

/** Called on every cron tick: scores the first project whose round is open. */
async function runDue() {
  const now = new Date();
  const [rows, projectIds] = await Promise.all([
    PageScoreScheduleRepository.listAll(),
    PageScoreRepository.listScorableProjectIds(),
  ]);
  const saved = new Map(rows.map((r) => [r.projectId, r]));
  for (const projectId of projectIds) {
    const row = saved.get(projectId);
    const frequency = parseFrequency(row?.frequency);
    const key = cycleKey(frequency, now);
    if (!key) continue;
    const roundDone = Boolean(row && row.cycleKey === key && row.done);
    try {
      // Each round re-tests pages on PageSpeed a few at a time, then scores
      // once they're in (or Google's quota says stop). A round that was
      // already scored by hand still gets its pages tested, then is scored
      // again so the new speed readings count.
      const start = cycleStart(frequency, now);
      const speed = start
        ? await PageSpeedService.refreshStale(projectId, `${start}T00:00:00Z`)
        : null;
      if (speed && speed.waiting > 0) return;
      if (roundDone && !(speed && speed.tried > 0)) continue;
      await PageScoreService.scoreProject(projectId);
    } catch (error) {
      console.error("[cron] Page scoring failed:", projectId, error);
      continue;
    }
    await PageScoreScheduleRepository.save({
      projectId,
      frequency,
      cycleKey: key,
      done: true,
    });
    return;
  }
}

export const PageScoreScheduleService = { get, set, scoreNow, runDue };
