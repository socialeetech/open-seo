import { createServerFn } from "@tanstack/react-start";
import { LocalSetupService } from "@/server/features/local-seo/services/LocalSetupService";
import { requireProjectContext } from "./middleware";
import {
  deleteCitationSchema,
  localSetupSchema,
  saveCitationSchema,
  saveLocalSettingsSchema,
} from "@/types/schemas/local-setup";

export const getLocalSetup = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(localSetupSchema)
  .handler(({ data, context }) =>
    LocalSetupService.getSetup(context.projectId, data.trackerId),
  );

export const saveLocalSettings = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(saveLocalSettingsSchema)
  .handler(({ data, context }) =>
    LocalSetupService.saveSettings({
      projectId: context.projectId,
      trackerId: data.trackerId,
      businessType: data.businessType,
      phone: data.phone,
      website: data.website,
      serviceAreas: data.serviceAreas,
    }),
  );

export const saveLocalCitation = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(saveCitationSchema)
  .handler(({ data, context }) =>
    LocalSetupService.saveCitation({
      projectId: context.projectId,
      trackerId: data.trackerId,
      directory: data.directory,
      status: data.status,
      listingUrl: data.listingUrl,
      nameShown: data.nameShown,
      addressShown: data.addressShown,
      phoneShown: data.phoneShown,
      notes: data.notes,
    }),
  );

export const deleteLocalCitation = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(deleteCitationSchema)
  .handler(({ data, context }) =>
    LocalSetupService.deleteCitation(
      context.projectId,
      data.trackerId,
      data.directory,
    ),
  );
