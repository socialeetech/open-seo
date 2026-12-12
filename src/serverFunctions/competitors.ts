import { createServerFn } from "@tanstack/react-start";
import { CompetitorService } from "@/server/features/competitors/services/CompetitorService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import {
  competitorOverviewSchema,
  keywordTopResultsSchema,
} from "@/types/schemas/competitors";

export const getCompetitorOverview = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(competitorOverviewSchema)
  .handler(async ({ context }) =>
    CompetitorService.getOverview(context.projectId),
  );

export const getKeywordTopResults = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(keywordTopResultsSchema)
  .handler(async ({ data, context }) =>
    CompetitorService.getKeywordTopResults({
      ...data,
      projectId: context.projectId,
    }),
  );
