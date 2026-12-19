import { z } from "zod";

// Wire shapes for the SEO Lab: change log, experiments and the GA4 key-event
// activity check. The server functions validate against these.

export const CHANGE_CATEGORIES = [
  "content",
  "technical",
  "links",
  "tracking",
  "other",
] as const;
export type ChangeCategory = (typeof CHANGE_CATEGORIES)[number];

export const EXPERIMENT_METRICS = [
  "clicks",
  "impressions",
  "position",
  "conversion_rate",
  "engagement_rate",
] as const;
export type ExperimentMetric = (typeof EXPERIMENT_METRICS)[number];

export const EXPERIMENT_STATUSES = [
  "proposed",
  "running",
  "concluded",
] as const;
export type ExperimentStatus = (typeof EXPERIMENT_STATUSES)[number];

const isoDaySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a YYYY-MM-DD date.");

const projectScoped = z.object({ projectId: z.string().min(1) });

export const addChangeSchema = projectScoped.extend({
  changeDate: isoDaySchema,
  url: z.string().trim().url().max(2000).nullable(),
  category: z.enum(CHANGE_CATEGORIES),
  summary: z.string().trim().min(3).max(1000),
});

export const listChangesSchema = projectScoped;

export const deleteChangeSchema = projectScoped.extend({
  changeId: z.string().min(1),
});

const pageUrlsSchema = z.array(z.string().trim().url().max(2000)).max(50);

export const createExperimentSchema = projectScoped.extend({
  code: z
    .string()
    .trim()
    .min(1)
    .max(20)
    .regex(/^[A-Za-z0-9-]+$/, "Letters, numbers and dashes only."),
  hypothesis: z.string().trim().min(3).max(1000),
  change: z.string().trim().min(3).max(2000),
  metric: z.enum(EXPERIMENT_METRICS),
  windowDays: z.number().int().min(14).max(180),
  decisionRule: z.string().trim().min(3).max(1000),
  // The smallest change worth acting on, set before the change ships: percent
  // for clicks, impressions and rates, positions for position.
  targetEffect: z.number().min(0.1).max(500).optional(),
  // What one key event is worth, so a lift can be read in money.
  valuePerConversion: z.number().min(0).max(1_000_000_000).optional(),
  testUrls: pageUrlsSchema.min(1),
  controlUrls: pageUrlsSchema,
});

export const suggestControlsSchema = projectScoped.extend({
  testUrls: pageUrlsSchema.min(1),
});

export const opportunitiesSchema = projectScoped;

export const experimentSegmentsSchema = projectScoped.extend({
  experimentId: z.string().min(1),
});

export const historyStatusSchema = projectScoped;

export const listExperimentsSchema = projectScoped;

export const startExperimentSchema = projectScoped.extend({
  experimentId: z.string().min(1),
  startDate: isoDaySchema,
});

export const concludeExperimentSchema = projectScoped.extend({
  experimentId: z.string().min(1),
  result: z.string().trim().min(3).max(3000),
});

export const experimentReadoutSchema = projectScoped.extend({
  experimentId: z.string().min(1),
});

export const keyEventActivitySchema = projectScoped;

export const wordpressStatusSchema = projectScoped;
export const connectWordpressSchema = projectScoped.extend({
  siteUrl: z.string().trim().min(3).max(300),
});

export const listPageInsightsSchema = projectScoped;

export const editImpactSchema = projectScoped;

export const siteScanSchema = projectScoped;

export const pageInsightsSchema = projectScoped.extend({
  url: z.string().trim().url().max(2000),
});

export const pageDeepDiveSchema = pageInsightsSchema.extend({
  days: z.union([z.literal(28), z.literal(90)]),
});

const planTerm = z.string().trim().toLowerCase().min(1).max(60);

export const seoPlanSettingsSchema = projectScoped.extend({
  priorityTerms: z.array(planTerm).max(40),
  ignoreTerms: z.array(planTerm).max(40),
});
