import { createServerFn } from "@tanstack/react-start";
import { ClarityService } from "@/server/features/cro/ClarityService";
import { CroService } from "@/server/features/cro/CroService";
import { AppError } from "@/server/lib/errors";
import { requireProjectContext } from "@/serverFunctions/middleware";
import {
  addCroRivalsSchema,
  connectClaritySchema,
  croPageSchema,
  croSiteSchema,
  removeCroRivalSchema,
  saveCroSettingsSchema,
} from "@/types/schemas/cro";

/** Errors lose their text on the way to the browser. These are written for the
 *  person reading them, so they travel as an answer (see `explained` there). */
async function answer<T>(run: Promise<T>) {
  try {
    return { ok: true as const, value: await run };
  } catch (error) {
    if (error instanceof AppError && error.code === "VALIDATION_ERROR")
      return { ok: false as const, message: error.message };
    throw error;
  }
}

export const getCroSite = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(croSiteSchema)
  .handler(({ context }) => answer(CroService.getSite(context.projectId)));

export const getCroSetup = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(croSiteSchema)
  .handler(({ context }) => CroService.getSetup(context.projectId));

export const getCroPage = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(croPageSchema)
  .handler(({ context, data }) =>
    answer(
      CroService.getPage({
        projectId: context.projectId,
        page: data.page,
        adText: data.adText,
      }),
    ),
  );

export const addCroRivals = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(addCroRivalsSchema)
  .handler(({ context, data }) =>
    answer(CroService.addRivals(context.projectId, data.page, data.urls)),
  );

export const removeCroRival = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(removeCroRivalSchema)
  .handler(async ({ context, data }) => {
    await CroService.removeRival(context.projectId, data.id);
    return { ok: true as const };
  });

export const saveCroSettings = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(saveCroSettingsSchema)
  .handler(async ({ context, data: { projectId: _projectId, ...patch } }) => {
    await CroService.saveSettings(context.projectId, patch);
    return { ok: true as const };
  });

export const connectClarity = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(connectClaritySchema)
  .handler(({ context, data }) =>
    answer(ClarityService.connect(context.projectId, data.token)),
  );

export const disconnectClarity = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(croSiteSchema)
  .handler(async ({ context }) => {
    await ClarityService.disconnect(context.projectId);
    return { ok: true as const };
  });
