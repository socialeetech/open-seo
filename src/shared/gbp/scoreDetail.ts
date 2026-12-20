import { z } from "zod";

const checkId = z.enum([
  "category",
  "reviews",
  "replies",
  "services",
  "description",
  "title",
  "nap",
  "posts",
  "media",
  "basics",
  "keywords",
]);
const basis = z.enum(["google", "practice", "data"]);
const action = z.object({
  title: z.string(),
  steps: z.array(z.string()),
  basis,
});

const scorecardSchema = z.object({
  score: z.number().nullable(),
  label: z.enum(["Strong", "Okay", "Needs work", "Weak"]).nullable(),
  checks: z.array(
    z.object({
      id: checkId,
      label: z.string(),
      weight: z.number(),
      points: z.number().nullable(),
      summary: z.string(),
      actions: z.array(action),
    }),
  ),
  actions: z.array(
    action.extend({
      checkId,
      checkLabel: z.string(),
      gain: z.number(),
    }),
  ),
  skipped: z.array(z.string()),
});

/** What one scoring run found, as saved so it can be opened again later. */
export const scoreDetailSchema = z.object({
  title: z.string(),
  mapsUrl: z.string().nullable().optional(),
  keywordSource: z.enum(["tracked", "google", "none"]),
  scorecard: scorecardSchema,
  warnings: z.array(z.string()),
});

export type ScoreDetail = z.infer<typeof scoreDetailSchema>;

export function parseScoreDetail(json: string | null): ScoreDetail | null {
  if (!json) return null;
  try {
    const parsed = scoreDetailSchema.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
