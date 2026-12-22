import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { AppError } from "@/server/lib/errors";
import { createGoogleAuthorizationUrl } from "@/server/features/google/googleOAuth";
import { GMC_INTEGRATION } from "@/server/features/google/merchantIntegration";
import { MerchantService } from "@/server/features/merchant/services/MerchantService";
import { getPublicOrigin } from "@/server/mcp/public-origin";
import {
  requireAuthenticatedContext,
  requireProjectContext,
} from "@/serverFunctions/middleware";

const projectScoped = z.object({ projectId: z.string().min(1) });

export const startGmcLink = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(z.object({ callbackURL: z.string().min(1) }))
  .handler(async ({ data, context }) => ({
    url: await createGoogleAuthorizationUrl({
      integration: GMC_INTEGRATION,
      userId: context.userId,
      callbackURL: data.callbackURL,
      publicOrigin: getPublicOrigin(getRequest()),
    }),
  }));

export const getMerchantStatus = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectScoped)
  .handler(({ context }) =>
    MerchantService.getStatus(context.projectId, context.userId),
  );

export const connectMerchant = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectScoped.extend({ merchantId: z.string().min(1).max(40) }))
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    try {
      await MerchantService.connect({
        projectId: context.projectId,
        organizationId: context.organizationId,
        userId: context.userId,
        merchantId: data.merchantId,
      });
    } catch (error) {
      // The browser only receives bare error codes, which would hide why Google
      // refused. These messages are written for the person connecting.
      if (error instanceof AppError && error.code === "VALIDATION_ERROR") {
        return { ok: false as const, message: error.message };
      }
      throw error;
    }
    await MerchantService.syncProject(context.projectId);
    return { ok: true as const };
  });

export const syncMerchant = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectScoped)
  .handler(async ({ context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    await MerchantService.syncProject(context.projectId);
    return { ok: true as const };
  });

export const disconnectMerchant = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectScoped)
  .handler(async ({ context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    await MerchantService.disconnect(context.projectId);
    return { ok: true as const };
  });
