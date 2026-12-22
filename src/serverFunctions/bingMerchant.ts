import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { BingMerchantService } from "@/server/features/bingMerchant/services/BingMerchantService";
import { AppError } from "@/server/lib/errors";
import { getPublicOrigin } from "@/server/mcp/public-origin";
import { requireProjectContext } from "@/serverFunctions/middleware";

const projectScoped = z.object({ projectId: z.string().min(1) });

export const getBingStatus = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectScoped)
  .handler(({ context }) => BingMerchantService.getStatus(context.projectId));

export const startBingLink = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectScoped.extend({ address: z.string().min(1).max(2000) }))
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    try {
      return {
        ok: true as const,
        url: await BingMerchantService.startLink({
          userId: context.userId,
          projectId: context.projectId,
          organizationId: context.organizationId,
          address: data.address,
          origin: getPublicOrigin(getRequest()),
        }),
      };
    } catch (error) {
      // Only bare codes reach the browser, so the reason travels as data.
      if (error instanceof AppError && error.code === "VALIDATION_ERROR") {
        return { ok: false as const, message: error.message };
      }
      throw error;
    }
  });

export const syncBing = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectScoped)
  .handler(async ({ context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    try {
      await BingMerchantService.syncProject(context.projectId);
    } catch (error) {
      if (error instanceof AppError && error.code === "VALIDATION_ERROR") {
        return { ok: false as const, message: error.message };
      }
      throw error;
    }
    return { ok: true as const };
  });

export const disconnectBing = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectScoped)
  .handler(async ({ context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    await BingMerchantService.disconnect(context.projectId);
    return { ok: true as const };
  });
