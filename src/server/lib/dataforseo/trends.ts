import { z } from "zod";
import { dataforseoGet, dataforseoPost } from "@/server/lib/dataforseo/core";
import {
  DataforseoChargedTaskError,
  failedResponseError,
  invalidFieldName,
  isNoResultsTask,
  isTaskInProgress,
  type DataforseoTaskLike,
} from "@/server/lib/dataforseo/envelope";

// Google Trends "Explore" on DataForSEO's standard queue: about a quarter of
// the live price, results in minutes. A task is billed when it is posted;
// collecting it through task_get is free. Related queries only come back for a
// single keyword per task.
const TRENDS_POST_PATH = "/v3/keywords_data/google_trends/explore/task_post";
const TRENDS_GET_PATH = "/v3/keywords_data/google_trends/explore/task_get";

const queryRowSchema = z
  .object({
    query: z.string(),
    value: z.union([z.number(), z.string()]).nullish(),
  })
  .passthrough();

const trendsItemSchema = z
  .object({
    type: z.string(),
    data: z
      .object({
        top: z.array(queryRowSchema).nullish(),
        rising: z.array(queryRowSchema).nullish(),
      })
      .nullish(),
  })
  .passthrough();

export type TrendsQuery = { query: string; value: number | string | null };
export type TrendsOutcome =
  | { status: "pending" }
  | { status: "failed"; message: string }
  | { status: "completed"; top: TrendsQuery[]; rising: TrendsQuery[] };

function cleanRows(rows: z.infer<typeof queryRowSchema>[] | null | undefined) {
  return (rows ?? []).map((row) => ({
    query: row.query,
    value: row.value ?? null,
  }));
}

/** Posts one keyword and returns the task id. Not retried on a 5xx, because a
 *  5xx does not prove the post went unbilled. */
export async function postTrendsTask(input: {
  keyword: string;
  locationCode: number;
  languageCode: string;
}): Promise<{ taskId: string; costUsd: number }> {
  const response = await dataforseoPost<DataforseoTaskLike & { id?: string }>(
    TRENDS_POST_PATH,
    [
      {
        keywords: [input.keyword],
        location_code: input.locationCode,
        language_code: input.languageCode,
        type: "web",
        time_range: "past_12_months",
        item_types: ["google_trends_queries_list"],
      },
    ],
    { maxServerErrorRetries: 0 },
  );
  if (!response || response.status_code !== 20000) {
    throw failedResponseError(response, "DataForSEO Trends task_post failed");
  }
  const entry = response.tasks?.[0];
  const billing = {
    path: TRENDS_POST_PATH.split("/").filter(Boolean),
    costUsd: entry?.cost ?? 0,
  };
  if (entry?.status_code !== 20100 || !entry.id) {
    const message = entry?.status_message || "DataForSEO created no task";
    throw new DataforseoChargedTaskError(
      message,
      billing,
      invalidFieldName(message) !== null,
    );
  }
  return { taskId: entry.id, costUsd: billing.costUsd };
}

/** Collects a posted Trends task. Free. */
export async function fetchTrendsTask(taskId: string): Promise<TrendsOutcome> {
  const response = await dataforseoGet<
    DataforseoTaskLike & { result?: Array<{ items?: unknown[] | null }> | null }
  >(`${TRENDS_GET_PATH}/${encodeURIComponent(taskId)}`);
  const task = response?.tasks?.[0];
  if (!response || response.status_code !== 20000 || !task) {
    throw failedResponseError(response, "DataForSEO Trends task_get failed");
  }
  if (isTaskInProgress(task)) return { status: "pending" };
  if (task.status_code !== 20000) {
    if (isNoResultsTask(task)) {
      return { status: "completed", top: [], rising: [] };
    }
    return {
      status: "failed",
      message:
        task.status_message || `DataForSEO task failed (${task.status_code})`,
    };
  }
  const items = task.result?.[0]?.items ?? [];
  const parsed = z.array(trendsItemSchema).safeParse(items);
  if (!parsed.success) {
    return { status: "failed", message: "Unreadable Trends response" };
  }
  const list = parsed.data.find(
    (item) => item.type === "google_trends_queries_list",
  );
  return {
    status: "completed",
    top: cleanRows(list?.data?.top),
    rising: cleanRows(list?.data?.rising),
  };
}
