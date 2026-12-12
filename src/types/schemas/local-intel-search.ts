import { z } from "zod";

export const LOCAL_INTEL_TABS = [
  "overview",
  "visibility",
  "competitors",
  "why",
  "reviews",
  "organic",
  "citations",
  "ai",
  "tasks",
  "setup",
] as const;
export type LocalIntelTab = (typeof LOCAL_INTEL_TABS)[number];

export const localIntelSearchSchema = z.object({
  location: z.string().optional().catch(undefined),
  tab: z.enum(LOCAL_INTEL_TABS).optional().catch(undefined),
});
export type LocalIntelSearch = z.infer<typeof localIntelSearchSchema>;
