import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { LocalTotalsService } from "@/server/features/local-seo/services/LocalTotalsService";
import { requireProjectContext } from "@/serverFunctions/middleware";

export const getLocalTotals = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    z.object({
      projectId: z.string().min(1),
      page: z.number().int().min(0).max(50).default(0),
    }),
  )
  .handler(async ({ data, context }) =>
    LocalTotalsService.getTotals(context.projectId, data.page),
  );
