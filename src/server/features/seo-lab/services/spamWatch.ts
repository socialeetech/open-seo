import { GscService } from "@/server/features/gsc/services/GscService";
import type { SeoTaskRepository } from "@/server/features/seo-lab/repositories/SeoTaskRepository";
import { SPAM_PATTERN, spamTask } from "@/shared/drop-watch/spam";
import { addDays } from "@/shared/experiments/windows";
import type { TaskDraft } from "@/shared/seo-tasks/types";

const KEY = "spam:";
const WINDOW_DAYS = 28;

/** A warning when Google shows the site for spam searches. One free request. */
export async function findSpam(
  projectId: string,
  lastDay: string,
  tasks: Awaited<ReturnType<typeof SeoTaskRepository.listExisting>>,
): Promise<TaskDraft | null> {
  const startDate = addDays(lastDay, 1 - WINDOW_DAYS);
  // Google keeps showing cleaned pages for weeks, so a finished job isn't
  // reopened before its numbers are all from after the fix.
  const handled = tasks.some(
    (t) =>
      t.key.startsWith(KEY) &&
      (t.status !== "done" || (t.doneAt ?? "").slice(0, 10) >= startDate),
  );
  if (handled) return null;
  const { rows } = await GscService.getPerformance({
    projectId,
    dimensions: ["query", "page"],
    filters: [
      {
        dimension: "query",
        operator: "includingRegex",
        expression: SPAM_PATTERN,
      },
    ],
    startDate,
    endDate: lastDay,
    rowLimit: 1_000,
    dataState: "final",
  });
  return spamTask(
    `${KEY}${lastDay}`,
    rows.flatMap(({ keys, impressions }) => {
      const [query, page] = keys ?? [];
      return query && page ? [{ query, page, impressions }] : [];
    }),
  );
}
