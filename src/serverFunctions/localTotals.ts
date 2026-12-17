import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { LocalTotalsService } from "@/server/features/local-seo/services/LocalTotalsService";
import { requireProjectContext } from "@/serverFunctions/middleware";

export const getLocalTotals = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(z.object({ projectId: z.string().min(1) }))
  .handler(async ({ context }) =>
    LocalTotalsService.getTotals(context.projectId),
  );
