import { z } from "zod";

export const competitorOverviewSchema = z.object({
  projectId: z.string().uuid(),
});

export const keywordTopResultsSchema = z.object({
  projectId: z.string().uuid(),
  configId: z.string().uuid(),
  trackingKeywordId: z.string().uuid(),
  device: z.enum(["desktop", "mobile"]),
});
