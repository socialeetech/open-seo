import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrgPermission } from "@/server/auth/org-gate";
import { ChannelService } from "@/server/features/channels/services/ChannelService";
import { CHANNEL_IDS, CHANNEL_STATUSES } from "@/shared/channels/channels";
import { requireProjectContext } from "@/serverFunctions/middleware";

const projectScoped = z.object({ projectId: z.string().min(1) });
const channel = z.enum(CHANNEL_IDS);
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const count = z.number().int().min(0).max(1_000_000_000_000).nullable();

export const getChannels = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectScoped)
  .handler(async ({ context }) => ChannelService.get(context.projectId));

export const saveChannelProfile = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    projectScoped.extend({
      channel,
      status: z.enum(CHANNEL_STATUSES),
      account: z.string().max(300).nullable(),
      note: z.string().max(1000).nullable(),
    }),
  )
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    await ChannelService.saveProfile({ ...data, projectId: context.projectId });
    return { ok: true as const };
  });

export const saveChannelMetric = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(
    projectScoped.extend({
      channel,
      month,
      views: count,
      clicks: count,
      items: count,
      issues: count,
    }),
  )
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    await ChannelService.saveMetric({ ...data, projectId: context.projectId });
    return { ok: true as const };
  });

export const removeChannelMetric = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(projectScoped.extend({ channel, month }))
  .handler(async ({ data, context }) => {
    requireOrgPermission(context, { integration: ["manage"] });
    await ChannelService.removeMetric(
      context.projectId,
      data.channel,
      data.month,
    );
    return { ok: true as const };
  });
