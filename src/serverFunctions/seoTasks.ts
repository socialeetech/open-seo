import { createServerFn } from "@tanstack/react-start";
import { SeoTaskService } from "@/server/features/seo-lab/services/SeoTaskService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import {
  seoTasksSchema,
  syncSeoTasksSchema,
  updateSeoTaskSchema,
} from "@/types/schemas/seoTasks";

export const getSeoTaskInputs = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(seoTasksSchema)
  .handler(async ({ context }) => SeoTaskService.getInputs(context.projectId));

export const listSeoTasks = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(seoTasksSchema)
  .handler(async ({ context }) => SeoTaskService.list(context.projectId));

export const syncSeoTasks = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(syncSeoTasksSchema)
  .handler(async ({ context, data }) =>
    SeoTaskService.sync({
      projectId: context.projectId,
      drafts: data.drafts,
      detectedKeys: data.detectedKeys,
      completeSources: data.completeSources,
      gsc: data.gsc,
    }),
  );

export const updateSeoTask = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(updateSeoTaskSchema)
  .handler(async ({ context, data }) =>
    SeoTaskService.setStatus({
      projectId: context.projectId,
      id: data.id,
      status: data.status,
      baseline: data.baseline,
    }),
  );
