import { z } from "zod";
import { CITATION_STATUSES, DIRECTORIES } from "@/shared/local-intel/citations";
import { localTrackerIdSchema } from "./local-seo";

const directoryId = z
  .string()
  .refine((id) => DIRECTORIES.some((d) => d.id === id), "Unknown directory.");
const MAX_AREAS = 20;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable();

export const localSetupSchema = localTrackerIdSchema;

export const saveLocalSettingsSchema = localTrackerIdSchema.extend({
  businessType: optionalText(80),
  phone: optionalText(30),
  website: optionalText(300),
  serviceAreas: z.array(z.string().trim().min(1).max(60)).max(MAX_AREAS),
});

export const saveCitationSchema = localTrackerIdSchema.extend({
  directory: directoryId,
  status: z.enum(CITATION_STATUSES),
  listingUrl: optionalText(300),
  nameShown: optionalText(160),
  addressShown: optionalText(300),
  phoneShown: optionalText(30),
  notes: optionalText(300),
});

export const deleteCitationSchema = localTrackerIdSchema.extend({
  directory: directoryId,
});
