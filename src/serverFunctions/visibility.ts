import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { VisibilityBriefService } from "@/server/features/visibility/services/VisibilityBriefService";
import { requireProjectContext } from "@/serverFunctions/middleware";

export const getVisibilityBrief = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(z.object({ projectId: z.string().min(1) }))
  .handler(async ({ context }) =>
    VisibilityBriefService.get({ projectId: context.projectId, limit: 8 }),
  );
