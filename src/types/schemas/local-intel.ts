import { z } from "zod";
import { TASK_SOURCES } from "@/shared/seo-tasks/types";
import { taskDraftSchema } from "./seoTasks";

export const localIntelSchema = z.object({
  projectId: z.string().min(1),
  trackerId: z.string().min(1),
});

export const syncLocalTasksSchema = localIntelSchema.extend({
  drafts: z.array(taskDraftSchema).max(120),
  detectedKeys: z.array(z.string().max(300)).max(1000),
  completeSources: z.array(z.enum(TASK_SOURCES)).max(TASK_SOURCES.length),
});
