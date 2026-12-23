import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { AiAnswerTargetService } from "@/server/features/ai-answers/services/AiAnswerTargetService";
import { requireProjectContext } from "@/serverFunctions/middleware";

// The dashboard skips the page scan: it fetches and reads the live site, which
// is too heavy to run on every dashboard visit. Agents get the full version.
export const getAiAnswerTargets = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(z.object({ projectId: z.string().min(1) }))
  .handler(async ({ context }) =>
    AiAnswerTargetService.get({
      projectId: context.projectId,
      limit: 6,
      withPageChecks: false,
    }),
  );
