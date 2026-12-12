import { createServerFn } from "@tanstack/react-start";
import { LocalIntelService } from "@/server/features/local-seo/services/LocalIntelService";
import { SeoTaskService } from "@/server/features/seo-lab/services/SeoTaskService";
import { requireProjectContext } from "./middleware";
import {
  localIntelSchema,
  syncLocalTasksSchema,
} from "@/types/schemas/local-intel";

export const getLocalIntel = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(localIntelSchema)
  .handler(({ data, context }) =>
    LocalIntelService.getIntel(context.projectId, data.trackerId),
  );

export const syncLocalTasks = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(syncLocalTasksSchema)
  .handler(async ({ data, context }) => {
    const scope = await LocalIntelService.syncScope(
      context.projectId,
      data.trackerId,
      data.drafts,
    );
    return SeoTaskService.sync({
      projectId: context.projectId,
      drafts: data.drafts,
      detectedKeys: data.detectedKeys,
      completeSources: data.completeSources,
      gsc: null,
      scope,
    });
  });
