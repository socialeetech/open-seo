import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { KeywordSurfacesService } from "@/server/features/keyword-surfaces/KeywordSurfacesService";
import { requireProjectContext } from "@/serverFunctions/middleware";

export const getKeywordSurfaces = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    z.object({
      projectId: z.string().min(1),
      keyword: z.string().trim().min(2).max(120),
    }),
  )
  .handler(async ({ data, context }) =>
    KeywordSurfacesService.getSurfaces(context.projectId, data.keyword),
  );
