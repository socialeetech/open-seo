import { z } from "zod";
import { AppError } from "@/server/lib/errors";
import { LocalSeoRepository } from "@/server/features/local-seo/repositories/LocalSeoRepository";
import { LocalSetupRepository } from "@/server/features/local-seo/repositories/localSetupQueries";
import type { CitationStatus } from "@/shared/local-intel/citations";

const areasSchema = z.array(z.string());

async function requireTracker(projectId: string, trackerId: string) {
  const tracker = await LocalSeoRepository.getTracker(projectId, trackerId);
  if (!tracker)
    throw new AppError(
      "VALIDATION_ERROR",
      "Local SEO tracker not found in this project.",
    );
  return tracker;
}

/** A bad value in the stored list means "no areas", not a broken page. */
function parseAreas(raw: string): string[] {
  try {
    const parsed = areasSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

async function getSetup(projectId: string, trackerId: string) {
  await requireTracker(projectId, trackerId);
  const [settings, citations, keywords] = await Promise.all([
    LocalSetupRepository.getSettings(projectId, trackerId),
    LocalSetupRepository.listCitations(projectId, trackerId),
    LocalSeoRepository.getKeywords(trackerId),
  ]);
  return {
    keywords: keywords.map((k) => k.keyword),
    settings: {
      businessType: settings?.businessType ?? null,
      phone: settings?.phone ?? null,
      website: settings?.website ?? null,
      serviceAreas: settings ? parseAreas(settings.serviceAreas) : [],
    },
    citations: citations.map((c) => ({
      directory: c.directory,
      status: c.status satisfies CitationStatus,
      listingUrl: c.listingUrl,
      nameShown: c.nameShown,
      addressShown: c.addressShown,
      phoneShown: c.phoneShown,
      notes: c.notes,
    })),
  };
}

async function saveSettings(input: {
  projectId: string;
  trackerId: string;
  businessType: string | null;
  phone: string | null;
  website: string | null;
  serviceAreas: string[];
}) {
  await requireTracker(input.projectId, input.trackerId);
  const areas = [...new Set(input.serviceAreas)];
  await LocalSetupRepository.saveSettings({
    projectId: input.projectId,
    trackerId: input.trackerId,
    businessType: input.businessType,
    phone: input.phone,
    website: input.website,
    serviceAreas: JSON.stringify(areas),
  });
  return { saved: true as const };
}

async function saveCitation(input: {
  projectId: string;
  trackerId: string;
  directory: string;
  status: CitationStatus;
  listingUrl: string | null;
  nameShown: string | null;
  addressShown: string | null;
  phoneShown: string | null;
  notes: string | null;
}) {
  await requireTracker(input.projectId, input.trackerId);
  await LocalSetupRepository.saveCitation(input);
  return { saved: true as const };
}

async function deleteCitation(
  projectId: string,
  trackerId: string,
  directory: string,
) {
  await requireTracker(projectId, trackerId);
  await LocalSetupRepository.deleteCitation(projectId, trackerId, directory);
  return { deleted: true as const };
}

export const LocalSetupService = {
  getSetup,
  saveSettings,
  saveCitation,
  deleteCitation,
};
