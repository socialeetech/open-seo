import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { BingService } from "@/server/features/bing/BingService";
import { requireProjectContext } from "@/serverFunctions/middleware";

const schema = z.object({
  projectId: z.string().min(1),
  days: z.union([z.literal(7), z.literal(28), z.literal(90)]).default(28),
});

export const getBingSummary = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(schema)
  .handler(async ({ data, context }) =>
    BingService.getSummary(context.projectId, data.days),
  );
