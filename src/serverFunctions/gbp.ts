import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { GbpScorecardService } from "@/server/features/local-seo/services/GbpScorecardService";
import { GbpScoreScheduleService } from "@/server/features/local-seo/services/GbpScoreScheduleService";
import { GbpService } from "@/server/features/local-seo/services/GbpService";
import { requireOrgPermission } from "@/server/auth/org-gate";
import {
  createGoogleAuthorizationUrl,
  GBP_INTEGRATION,
} from "@/server/features/google/googleOAuth";
import { getPublicOrigin } from "@/server/mcp/public-origin";
import {
  requireAuthenticatedContext,
  requireProjectContext,
} from "./middleware";
import {
  createGbpPostSchema,
  gbpScoreFrequencySchema,
  gbpScorecardSchema,
  localProjectSchema,
  linkGbpSchema,
  setGbpExtrasSchema,
  localTrackerIdSchema,
  startGbpLinkSchema,
} from "@/types/schemas/local-seo";

export const startGbpLink = createServerFn({ method: "POST" })
  .middleware(requireAuthenticatedContext)
  .validator(startGbpLinkSchema)
  .handler(async ({ data, context }) => ({
    url: await createGoogleAuthorizationUrl({
      integration: GBP_INTEGRATION,
      userId: context.userId,
      callbackURL: data.callbackURL,
      publicOrigin: getPublicOrigin(getRequest()),
    }),
  }));

export const getGbpStatus = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(localTrackerIdSchema)
  .handler(({ data, context }) =>
    GbpService.getStatus(context.projectId, data.trackerId, context.userId),
  );

export const getGbpProjectStatus = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(localProjectSchema)
  .handler(({ context }) =>
    GbpService.getProjectStatus(context.projectId, context.userId),
  );

export const listGbpProjectLocations = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(localProjectSchema)
  .handler(({ context }) => GbpService.listLocations(context.userId));

export const listGbpLocations = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(localTrackerIdSchema)
  .handler(({ context }) => GbpService.listLocations(context.userId));

export const linkGbpLocation = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(linkGbpSchema)
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    await GbpService.link({
      projectId: context.projectId,
      trackerId: data.trackerId,
      userId: context.userId,
      accountName: data.accountName,
      locationName: data.locationName,
    });
    return { linked: true as const };
  });

export const setGbpExtraLocations = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(setGbpExtrasSchema)
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    return GbpService.setExtraLocations({
      projectId: context.projectId,
      userId: context.userId,
      locations: data.locations,
    });
  });

export const unlinkGbpLocation = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(localTrackerIdSchema)
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    await GbpService.unlink(context.projectId, data.trackerId);
    return { linked: false as const };
  });

export const getGbpOverview = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(localTrackerIdSchema)
  .handler(({ data, context }) =>
    GbpService.getOverview(context.projectId, data.trackerId),
  );

export const getGbpScorecard = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(gbpScorecardSchema)
  .handler(({ data, context }) =>
    GbpScorecardService.getScorecard(context.projectId, data.locationName),
  );

export const getGbpSavedScorecard = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(gbpScorecardSchema)
  .handler(({ data, context }) =>
    GbpScorecardService.getSavedScorecard(context.projectId, data.locationName),
  );

export const listGbpScoreProfiles = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(localProjectSchema)
  .handler(({ context }) =>
    GbpScorecardService.listProfiles(context.projectId),
  );

export const getGbpScoreSchedule = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(localProjectSchema)
  .handler(({ context }) => GbpScoreScheduleService.get(context.projectId));

export const setGbpScoreSchedule = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(gbpScoreFrequencySchema)
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    await GbpScoreScheduleService.set(context.projectId, data.frequency);
    return GbpScoreScheduleService.get(context.projectId);
  });

export const getGbpReviews = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(localTrackerIdSchema)
  .handler(({ data, context }) =>
    GbpService.getReviews(context.projectId, data.trackerId),
  );

export const createGbpPost = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(createGbpPostSchema)
  .handler(({ data, context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    return GbpService.createPost({
      projectId: context.projectId,
      trackerId: data.trackerId,
      summary: data.summary,
      cta: data.cta,
      url: data.url,
    });
  });
