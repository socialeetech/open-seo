import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { PageSpeedService } from "@/server/features/pagespeed/services/PageSpeedService";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { requireProjectContext } from "@/serverFunctions/middleware";

const projectScoped = z.object({ projectId: z.string().min(1) });

export const getPageSpeedOverview = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectScoped)
  .handler(async ({ context }) =>
    PageSpeedService.getOverview(context.projectId),
  );

/** Checks the next few pages. Free, but each check is a slow outbound call. */
export const checkPageSpeed = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectScoped)
  .handler(async ({ context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    return PageSpeedService.checkNext(context.projectId);
  });
