import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { PageScoreScheduleService } from "@/server/features/page-score/services/PageScoreScheduleService";
import { PageScoreService } from "@/server/features/page-score/services/PageScoreService";
import { SCORE_FREQUENCIES } from "@/shared/gbp/scoreSchedule";
import { requireProjectContext } from "./middleware";

const projectSchema = z.object({ projectId: z.string().min(1) });
const pageSchema = projectSchema.extend({ page: z.string().min(1).max(600) });
const frequencySchema = projectSchema.extend({
  frequency: z.enum(SCORE_FREQUENCIES),
});

export const listPageScores = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectSchema)
  .handler(({ context }) => PageScoreService.list(context.projectId));

export const getPageScore = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(pageSchema)
  .handler(({ data, context }) =>
    PageScoreService.detail(context.projectId, data.page),
  );

export const scorePagesNow = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectSchema)
  .handler(({ context }) =>
    PageScoreScheduleService.scoreNow(context.projectId),
  );

export const getPageScoreSchedule = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectSchema)
  .handler(({ context }) => PageScoreScheduleService.get(context.projectId));

export const setPageScoreSchedule = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(frequencySchema)
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    await PageScoreScheduleService.set(context.projectId, data.frequency);
    return PageScoreScheduleService.get(context.projectId);
  });

export const checkPageScoreSpeed = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(pageSchema)
  .handler(({ data, context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    return PageScoreService.checkSpeed(context.projectId, data.page);
  });
