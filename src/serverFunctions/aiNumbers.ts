import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { AiNumbersService } from "@/server/features/ai-numbers/services/AiNumbersService";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { requireProjectContext } from "@/serverFunctions/middleware";

const projectScoped = z.object({ projectId: z.string().min(1) });

export const getAiNumbers = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectScoped)
  .handler(async ({ context }) =>
    AiNumbersService.getNumbers(context.projectId),
  );

export const saveChatgptHubWeek = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    projectScoped.extend({
      weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      shown: z.number().int().min(0).max(100_000_000),
      clicks: z.number().int().min(0).max(100_000_000),
    }),
  )
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    await AiNumbersService.saveHubEntry({
      ...data,
      projectId: context.projectId,
    });
    return { ok: true as const };
  });

export const removeChatgptHubWeek = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectScoped.extend({ id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    await AiNumbersService.removeHubEntry(context.projectId, data.id);
    return { ok: true as const };
  });
