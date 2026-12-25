import { createServerFn } from "@tanstack/react-start";
import { SeoTaskService } from "@/server/features/seo-lab/services/SeoTaskService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import {
  addSeoTaskSchema,
  decideSeoTaskSchema,
  removeSeoTaskSchema,
  seoTasksSchema,
  syncSeoTasksSchema,
  updateSeoTaskDetailsSchema,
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
      withdrawnKeys: data.withdrawnKeys,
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

export const updateSeoTaskDetails = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(updateSeoTaskDetailsSchema)
  .handler(async ({ context, data }) =>
    SeoTaskService.setDetails(context.projectId, data.id, {
      assignee: data.assignee || null,
      dueDate: data.dueDate ?? null,
    }),
  );

export const decideSeoTask = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(decideSeoTaskSchema)
  .handler(async ({ context, data }) => {
    await SeoTaskService.decide(context.projectId, data.id, data.approval);
    return { ok: true as const };
  });

export const addSeoTask = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(addSeoTaskSchema)
  .handler(async ({ context, data }) =>
    SeoTaskService.addManual({
      projectId: context.projectId,
      title: data.title.trim(),
      detail: data.detail.trim(),
      steps: data.steps.map((s) => s.trim()).filter(Boolean),
      category: data.category,
      url: data.url?.trim() || null,
      priority: data.priority,
    }),
  );

export const removeSeoTask = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(removeSeoTaskSchema)
  .handler(async ({ context, data }) => {
    await SeoTaskService.removeManual(context.projectId, data.id);
    return { ok: true as const };
  });
