import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { GrowthService } from "@/server/features/growth/services/GrowthService";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { METRICS } from "@/shared/growth/growth";
import { requireProjectContext } from "@/serverFunctions/middleware";

const projectScoped = z.object({ projectId: z.string().min(1) });

export const getGrowth = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectScoped)
  .handler(async ({ context }) => GrowthService.get(context.projectId));

export const addGrowthTarget = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    projectScoped.extend({
      metric: z.enum(METRICS),
      target: z.number().int().min(1).max(1_000_000_000),
      dueDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .nullable(),
    }),
  )
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    await GrowthService.addTarget({ ...data, projectId: context.projectId });
    return { ok: true as const };
  });

export const removeGrowthTarget = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectScoped.extend({ id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    await GrowthService.removeTarget(context.projectId, data.id);
    return { ok: true as const };
  });
