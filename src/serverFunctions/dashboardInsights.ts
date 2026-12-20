import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { DashboardMonthlyService } from "@/server/features/dashboard/services/DashboardMonthlyService";
import { DashboardTrendsService } from "@/server/features/dashboard/services/DashboardTrendsService";
import { DashboardWorkService } from "@/server/features/dashboard/services/DashboardWorkService";
import { requireProjectContext } from "@/serverFunctions/middleware";

const projectScoped = z.object({ projectId: z.string().min(1) });

export const getDashboardMonthlySearch = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectScoped)
  .handler(async ({ context }) =>
    DashboardMonthlyService.search(context.projectId),
  );

export const getDashboardMonthlyOther = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectScoped)
  .handler(async ({ context }) =>
    DashboardMonthlyService.everythingElse(context.projectId),
  );

export const getDashboardTrends = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectScoped)
  .handler(async ({ context }) =>
    DashboardTrendsService.get(context.projectId),
  );

export const getDashboardWork = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectScoped)
  .handler(async ({ context }) => DashboardWorkService.get(context.projectId));
