import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { ContentIdeasService } from "@/server/features/content-ideas/services/ContentIdeasService";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { requireProjectContext } from "@/serverFunctions/middleware";

const projectScopedSchema = z.object({ projectId: z.string().min(1) });

/** Collect anything finished (free), then return the ranked ideas. */
export const getContentIdeas = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectScopedSchema)
  .handler(async ({ context }) => {
    await ContentIdeasService.collectPending(context.projectId);
    return ContentIdeasService.getIdeas(context.projectId);
  });

/** Ask DataForSEO for the next batch (standard queue, a few cents). */
export const refreshContentIdeas = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectScopedSchema)
  .handler(async ({ context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    return ContentIdeasService.requestRefresh(context.projectId);
  });
