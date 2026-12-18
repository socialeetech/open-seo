import { AppError } from "@/server/lib/errors";
import {
  METRICS,
  TARGET_WINDOW,
  addDays,
  lastDay,
  windowTotal,
  type Metric,
} from "@/shared/growth/growth";
import { SeoTargetRepository } from "../repositories/SeoTargetRepository";
import { readDailySeries } from "./dailySeries";

const MONTHS_BACK = 3;
const MAX_TARGETS = 20;

const today = () => new Date().toISOString().slice(0, 10);

/** First day of the month `MONTHS_BACK` months before today's. */
function rangeStart(day: string): string {
  const d = new Date(`${day.slice(0, 7)}-01T00:00:00.000Z`);
  d.setUTCMonth(d.getUTCMonth() - MONTHS_BACK);
  return d.toISOString().slice(0, 10);
}

async function get(projectId: string) {
  const day = today();
  const [series, targets] = await Promise.all([
    readDailySeries(projectId, rangeStart(day), addDays(day, -1)),
    SeoTargetRepository.list(projectId),
  ]);
  return {
    today: day,
    series,
    targets: targets.map((t) => ({
      id: t.id,
      metric: t.metric,
      target: t.target,
      startValue: t.startValue,
      dueDate: t.dueDate,
      createdOn: t.createdOn,
    })),
  };
}

async function addTarget(input: {
  projectId: string;
  metric: Metric;
  target: number;
  dueDate: string | null;
}) {
  if (!METRICS.includes(input.metric)) {
    throw new AppError("VALIDATION_ERROR", "Pick a metric from the list.");
  }
  const day = today();
  if (input.dueDate && input.dueDate <= day) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Pick a date in the future, or leave it empty.",
    );
  }
  const existing = await SeoTargetRepository.list(input.projectId);
  if (existing.length >= MAX_TARGETS) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Remove a target before adding another.",
    );
  }
  // Where the site stands today, so progress counts from there.
  const series = await readDailySeries(
    input.projectId,
    addDays(day, -45),
    addDays(day, -1),
  );
  const points = series[input.metric];
  const end = points ? lastDay(points) : null;
  await SeoTargetRepository.insert({
    id: crypto.randomUUID(),
    projectId: input.projectId,
    metric: input.metric,
    target: input.target,
    startValue: points && end ? windowTotal(points, end, TARGET_WINDOW) : null,
    dueDate: input.dueDate,
    createdOn: day,
    createdAt: new Date().toISOString(),
  });
}

async function removeTarget(projectId: string, id: string) {
  await SeoTargetRepository.remove(projectId, id);
}

export const GrowthService = { get, addTarget, removeTarget };
