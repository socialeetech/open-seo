import { createServerFn } from "@tanstack/react-start";
import { Ga4KeyEventActivityService } from "@/server/features/seo-lab/services/Ga4KeyEventActivityService";
import { PageDeepDiveService } from "@/server/features/seo-lab/services/PageDeepDiveService";
import { PageInsightsService } from "@/server/features/seo-lab/services/PageInsightsService";
import { SiteScanService } from "@/server/features/seo-lab/services/SiteScanService";
import { EditImpactService } from "@/server/features/seo-lab/services/EditImpactService";
import { WordpressSyncService } from "@/server/features/seo-lab/services/WordpressSyncService";
import { SeoPlanService } from "@/server/features/seo-lab/services/SeoPlanService";
import { SeoLabService } from "@/server/features/seo-lab/services/SeoLabService";
import { ExperimentInsightsService } from "@/server/features/seo-lab/services/ExperimentInsightsService";
import { HistoryService } from "@/server/features/seo-lab/services/HistoryService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import {
  addChangeSchema,
  concludeExperimentSchema,
  connectWordpressSchema,
  createExperimentSchema,
  deleteChangeSchema,
  editImpactSchema,
  siteScanSchema,
  experimentReadoutSchema,
  experimentSegmentsSchema,
  historyStatusSchema,
  opportunitiesSchema,
  suggestControlsSchema,
  keyEventActivitySchema,
  listChangesSchema,
  listPageInsightsSchema,
  listExperimentsSchema,
  pageDeepDiveSchema,
  pageInsightsSchema,
  seoPlanSettingsSchema,
  startExperimentSchema,
  wordpressStatusSchema,
} from "@/types/schemas/seoLab";

// Everything here is a person using the Lab screen, so writes are authored "user".

export const listChanges = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(listChangesSchema)
  .handler(async ({ context }) => SeoLabService.listChanges(context.projectId));

export const addChange = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(addChangeSchema)
  .handler(async ({ data, context }) =>
    SeoLabService.addChange({
      projectId: context.projectId,
      changeDate: data.changeDate,
      url: data.url,
      category: data.category,
      summary: data.summary,
      createdBy: "user",
    }),
  );

export const deleteChange = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(deleteChangeSchema)
  .handler(async ({ data, context }) =>
    SeoLabService.deleteChange(context.projectId, data.changeId),
  );

export const listExperiments = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(listExperimentsSchema)
  .handler(async ({ context }) =>
    SeoLabService.listExperiments(context.projectId),
  );

export const createExperiment = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(createExperimentSchema)
  .handler(async ({ data, context }) =>
    SeoLabService.createExperiment({
      projectId: context.projectId,
      code: data.code,
      hypothesis: data.hypothesis,
      change: data.change,
      metric: data.metric,
      windowDays: data.windowDays,
      decisionRule: data.decisionRule,
      targetEffect: data.targetEffect ?? null,
      valuePerConversion: data.valuePerConversion ?? null,
      testUrls: data.testUrls,
      controlUrls: data.controlUrls,
      createdBy: "user",
    }),
  );

export const startExperiment = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(startExperimentSchema)
  .handler(async ({ data, context }) =>
    SeoLabService.startExperiment(
      context.projectId,
      data.experimentId,
      data.startDate,
    ),
  );

export const concludeExperiment = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(concludeExperimentSchema)
  .handler(async ({ data, context }) =>
    SeoLabService.concludeExperiment(
      context.projectId,
      data.experimentId,
      data.result,
    ),
  );

export const getExperimentReadout = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(experimentReadoutSchema)
  .handler(async ({ data, context }) =>
    SeoLabService.getReadout(context.projectId, data.experimentId),
  );

export const getKeyEventActivity = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(keyEventActivitySchema)
  .handler(async ({ context }) =>
    Ga4KeyEventActivityService.getKeyEventActivity(context.projectId),
  );

export const getWordpressStatus = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(wordpressStatusSchema)
  .handler(async ({ context }) =>
    WordpressSyncService.status(context.projectId),
  );

export const connectWordpress = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(connectWordpressSchema)
  .handler(async ({ data, context }) =>
    WordpressSyncService.connect(context.projectId, data.siteUrl),
  );

export const syncWordpress = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(wordpressStatusSchema)
  .handler(async ({ context }) =>
    WordpressSyncService.syncProject(context.projectId),
  );

export const disconnectWordpress = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(wordpressStatusSchema)
  .handler(async ({ context }) => {
    await WordpressSyncService.disconnect(context.projectId);
    return { ok: true };
  });

export const listPageInsights = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(listPageInsightsSchema)
  .handler(async ({ context }) =>
    PageInsightsService.listPages(context.projectId),
  );

export const getPageInsights = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(pageInsightsSchema)
  .handler(async ({ data, context }) =>
    PageInsightsService.getPage(context.projectId, data.url),
  );

export const getPageTraffic = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(pageDeepDiveSchema)
  .handler(async ({ data, context }) =>
    PageDeepDiveService.getTraffic(context.projectId, data.url, data.days),
  );

export const getPageJourney = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(pageDeepDiveSchema)
  .handler(async ({ data, context }) =>
    PageDeepDiveService.getJourney(context.projectId, data.url, data.days),
  );

export const getEditImpact = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(editImpactSchema)
  .handler(async ({ context }) =>
    EditImpactService.getEditImpact(context.projectId),
  );

export const getLinkMap = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(siteScanSchema)
  .handler(async ({ context }) =>
    SiteScanService.getLinkMap(context.projectId),
  );

export const getAeoReadiness = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(siteScanSchema)
  .handler(async ({ context }) =>
    SiteScanService.getAeoReadiness(context.projectId),
  );

export const getContentGapData = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(siteScanSchema)
  .handler(async ({ context }) =>
    SiteScanService.getContentGapData(context.projectId),
  );

export const getSeoPlan = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(siteScanSchema)
  .handler(async ({ context }) => SeoPlanService.getData(context.projectId));

export const saveSeoPlanSettings = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(seoPlanSettingsSchema)
  .handler(async ({ context, data }) =>
    SeoPlanService.saveSettings(context.projectId, {
      priorityTerms: data.priorityTerms,
      ignoreTerms: data.ignoreTerms,
    }),
  );

export const suggestExperimentControls = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(suggestControlsSchema)
  .handler(async ({ data, context }) =>
    ExperimentInsightsService.controlsFor(context.projectId, data.testUrls),
  );

export const getConversionOpportunities = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(opportunitiesSchema)
  .handler(async ({ context }) =>
    ExperimentInsightsService.opportunitiesFor(context.projectId),
  );

export const getExperimentSegments = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(experimentSegmentsSchema)
  .handler(async ({ data, context }) =>
    ExperimentInsightsService.segmentsFor(context.projectId, data.experimentId),
  );

export const getHistoryStatus = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(historyStatusSchema)
  .handler(async ({ context }) => HistoryService.status(context.projectId));
