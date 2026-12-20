import { GbpExtraLocationRepository } from "@/server/features/local-seo/repositories/GbpExtraLocationRepository";
import { GbpRepository } from "@/server/features/local-seo/repositories/GbpRepository";
import { GbpScoreScheduleRepository } from "@/server/features/local-seo/repositories/GbpScoreScheduleRepository";
import { GbpScorecardService } from "@/server/features/local-seo/services/GbpScorecardService";
import {
  cycleKey,
  nextCycleStart,
  parseFrequency,
  type ScoreFrequency,
} from "@/shared/gbp/scoreSchedule";

// One cron tick has a small budget of outside requests, and a scorecard makes
// about ten, so a tick reads a few profiles and the round carries on next tick.
const PER_TICK = 3;

/** The frequency, when the next round starts, and how far this round got. */
async function get(projectId: string) {
  const now = new Date();
  const row = await GbpScoreScheduleRepository.get(projectId);
  const frequency = parseFrequency(row?.frequency);
  const key = cycleKey(frequency, now);
  const names = await GbpScorecardService.locationNames(projectId);
  const inRound = Boolean(row && key && row.cycleKey === key);
  return {
    frequency,
    nextRun: nextCycleStart(frequency, now),
    total: names.length,
    // Nothing is read until a round starts; a round that finished shows all.
    read: inRound && row ? Math.min(row.cursor, names.length) : 0,
    roundDone: inRound && Boolean(row?.done),
  };
}

async function set(projectId: string, frequency: ScoreFrequency) {
  const row = await GbpScoreScheduleRepository.get(projectId);
  if (row && parseFrequency(row.frequency) === frequency) return;
  await GbpScoreScheduleRepository.save({
    projectId,
    frequency,
    cycleKey: null,
    cursor: 0,
    done: false,
  });
}

/** Called on every cron tick: reads the next few profiles of one project whose
 *  round is still open. Quick when nothing is due. */
async function runDue() {
  const now = new Date();
  const [rows, linked, extra] = await Promise.all([
    GbpScoreScheduleRepository.listAll(),
    GbpRepository.listLinkedProjectIds(),
    GbpExtraLocationRepository.listProjectIds(),
  ]);
  const saved = new Map(rows.map((r) => [r.projectId, r]));
  for (const projectId of new Set([...linked, ...extra])) {
    const row = saved.get(projectId);
    const frequency = parseFrequency(row?.frequency);
    const key = cycleKey(frequency, now);
    if (!key) continue;
    const fresh = !row || row.cycleKey !== key;
    if (!fresh && row.done) continue;
    const cursor = fresh ? 0 : row.cursor;
    const names = await GbpScorecardService.locationNames(projectId);
    const batch = names.slice(cursor, cursor + PER_TICK);
    for (const locationName of batch) {
      try {
        await GbpScorecardService.getScorecard(projectId, locationName);
      } catch (error) {
        // One profile Google won't read shouldn't hold up the others.
        console.error(
          "[cron] GBP scoring failed:",
          projectId,
          locationName,
          error,
        );
      }
    }
    const next = cursor + batch.length;
    await GbpScoreScheduleRepository.save({
      projectId,
      frequency,
      cycleKey: key,
      cursor: next,
      done: next >= names.length,
    });
    return;
  }
}

export const GbpScoreScheduleService = { get, set, runDue };
