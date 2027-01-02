import { z } from "zod";
import { MEASUREMENT_ID } from "@/shared/cro/trackingScript";
import { SITE_TYPES } from "@/shared/cro/types";

const projectId = z.string().min(1);
const page = z.string().trim().min(1).max(600);

/** Whose visits to look at, from where and how far back. */
export const croViewSchema = z.object({
  audience: z.string().trim().min(1).max(80),
  source: z.string().trim().min(1).max(40).nullable(),
  days: z.union([z.literal(28), z.literal(90)]),
});

export const croProjectSchema = z.object({ projectId });

export const croSiteSchema = z.object({ projectId, view: croViewSchema });

export const croOfferSchema = z.object({ projectId, page });

export const croPageSchema = z.object({
  projectId,
  page,
  adText: z.string().trim().max(1500).nullable(),
  view: croViewSchema,
});

export const rivalUrlsSchema = z
  .array(z.url({ protocol: /^https?$/ }).max(600))
  .min(1)
  .max(5);

export const addCroRivalsSchema = z.object({
  projectId,
  page,
  urls: rivalUrlsSchema,
});

export const removeCroRivalSchema = z.object({
  projectId,
  id: z.string().min(1),
});

export const saveCroSettingsSchema = z.object({
  projectId,
  siteType: z.enum(SITE_TYPES).nullable().optional(),
  goalEvent: z.string().trim().min(1).max(100).nullable().optional(),
  measurementId: z
    .string()
    .trim()
    .toUpperCase()
    .regex(MEASUREMENT_ID, "It looks like G-AB12CD34EF.")
    .nullable()
    .optional(),
});

export const connectClaritySchema = z.object({
  projectId,
  token: z.string().trim().min(20).max(4000),
});
