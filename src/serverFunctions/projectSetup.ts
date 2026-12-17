import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { ProjectSetupService } from "@/server/features/dashboard/services/ProjectSetupService";
import { requireProjectContext } from "@/serverFunctions/middleware";

export const getProjectSetup = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(z.object({ projectId: z.string().min(1) }))
  .handler(async ({ context }) =>
    ProjectSetupService.getStatus(context.projectId),
  );
