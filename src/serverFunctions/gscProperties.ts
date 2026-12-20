import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { GscPropertiesService } from "@/server/features/gsc/services/GscPropertiesService";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { requireProjectContext } from "@/serverFunctions/middleware";

const projectScopedSchema = z.object({ projectId: z.string().min(1) });
const combinedSchema = projectScopedSchema.extend({
  days: z.union([z.literal(7), z.literal(28), z.literal(90)]).default(28),
});
const addSchema = projectScopedSchema.extend({
  accountId: z.string().min(1),
  siteUrl: z.string().min(1),
});
const syncSchema = projectScopedSchema.extend({
  extras: z
    .array(
      z.object({
        accountId: z.string().min(1),
        siteUrl: z.string().min(1),
      }),
    )
    .max(8),
});
const removeSchema = projectScopedSchema.extend({ id: z.string().min(1) });

export const getCombinedGscPerformance = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(combinedSchema)
  .handler(async ({ data, context }) =>
    GscPropertiesService.getCombined({
      projectId: context.projectId,
      days: data.days,
    }),
  );

export const addGscProperty = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(addSchema)
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    await GscPropertiesService.addProperty({
      projectId: context.projectId,
      organizationId: context.organizationId,
      userId: context.userId,
      accountId: data.accountId,
      siteUrl: data.siteUrl,
    });
    return { ok: true as const };
  });

export const removeGscProperty = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(removeSchema)
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    await GscPropertiesService.removeProperty({
      projectId: context.projectId,
      id: data.id,
    });
    return { ok: true as const };
  });

export const setGscExtraProperties = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(syncSchema)
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    return GscPropertiesService.syncExtras({
      projectId: context.projectId,
      organizationId: context.organizationId,
      userId: context.userId,
      extras: data.extras,
    });
  });
