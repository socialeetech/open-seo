import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { DashboardMonthlyService } from "@/server/features/dashboard/services/DashboardMonthlyService";
import { DashboardTrendsService } from "@/server/features/dashboard/services/DashboardTrendsService";
import { DashboardWorkService } from "@/server/features/dashboard/services/DashboardWorkService";
import { getGoogleHealth } from "@/server/features/google/googleHealth";
import { requireProjectContext } from "@/serverFunctions/middleware";

const projectScoped = z.object({ projectId: z.string().min(1) });
const monthly = projectScoped.extend({
  months: z.union([z.literal(4), z.literal(6), z.literal(12)]).default(4),
});

export const getDashboardMonthlySearch = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(monthly)
  .handler(async ({ data, context }) =>
    DashboardMonthlyService.search(context.projectId, data.months),
  );

export const getDashboardMonthlyOther = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(monthly)
  .handler(async ({ data, context }) =>
    DashboardMonthlyService.everythingElse(context.projectId, data.months),
  );

export const getDashboardMonthlyGa4Extras = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(monthly)
  .handler(async ({ data, context }) =>
    DashboardMonthlyService.ga4Extras(context.projectId, data.months),
  );

export const getDashboardMonthlyGbpPage = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(monthly.extend({ page: z.number().int().min(1).max(50) }))
  .handler(async ({ data, context }) =>
    DashboardMonthlyService.gbpPage(context.projectId, data.months, data.page),
  );

export const getDashboardTrends = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectScoped)
  .handler(async ({ context }) =>
    DashboardTrendsService.get(context.projectId),
  );

export const getProjectGoogleHealth = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectScoped)
  .handler(async ({ context }) => getGoogleHealth(context.projectId));

export const getDashboardWork = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectScoped)
  .handler(async ({ context }) => DashboardWorkService.get(context.projectId));
