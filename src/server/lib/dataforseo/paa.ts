import { z } from "zod";
import { dataforseoGet } from "@/server/lib/dataforseo/core";
import {
  failedResponseError,
  isNoResultsTask,
  isTaskInProgress,
  type DataforseoTaskLike,
} from "@/server/lib/dataforseo/envelope";

// People Also Ask questions and related searches out of a queued organic SERP
// task. The task itself is posted with postSerpTask (standard queue); this
// reads the finished result. Collection is free.
const itemSchema = z
  .object({ type: z.string(), items: z.array(z.unknown()).nullish() })
  .passthrough();
const askElementSchema = z.object({ title: z.string() }).passthrough();

export type PaaOutcome =
  | { status: "pending" }
  | { status: "failed"; message: string }
  | { status: "completed"; questions: string[]; relatedSearches: string[] };

export async function fetchPaaTask(taskId: string): Promise<PaaOutcome> {
  const response = await dataforseoGet<
    DataforseoTaskLike & { result?: Array<{ items?: unknown[] | null }> | null }
  >(`/v3/serp/google/organic/task_get/advanced/${encodeURIComponent(taskId)}`);
  const task = response?.tasks?.[0];
  if (!response || response.status_code !== 20000 || !task) {
    throw failedResponseError(response, "DataForSEO SERP task_get failed");
  }
  if (isTaskInProgress(task)) return { status: "pending" };
  if (task.status_code !== 20000) {
    if (isNoResultsTask(task)) {
      return { status: "completed", questions: [], relatedSearches: [] };
    }
    return {
      status: "failed",
      message:
        task.status_message || `DataForSEO task failed (${task.status_code})`,
    };
  }
  const parsed = z.array(itemSchema).safeParse(task.result?.[0]?.items ?? []);
  if (!parsed.success) {
    return { status: "failed", message: "Unreadable SERP response" };
  }
  const itemsOf = (type: string) =>
    parsed.data
      .filter((item) => item.type === type)
      .flatMap((item) => item.items ?? []);
  const questions = itemsOf("people_also_ask").flatMap((element) => {
    const ask = askElementSchema.safeParse(element);
    return ask.success ? [ask.data.title] : [];
  });
  const relatedSearches = itemsOf("related_searches").flatMap((element) =>
    typeof element === "string" ? [element] : [],
  );
  return { status: "completed", questions, relatedSearches };
}
