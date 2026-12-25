import { z } from "zod";
import { sort } from "remeda";
import { BingService } from "@/server/features/bing/BingService";
import { ChannelService } from "@/server/features/channels/services/ChannelService";
import { PageScoreService } from "@/server/features/page-score/services/PageScoreService";
import { SeoTaskService } from "@/server/features/seo-lab/services/SeoTaskService";
import { VisibilityBriefService } from "@/server/features/visibility/services/VisibilityBriefService";
import { buildProjectMeta } from "@/server/mcp/context";
import { mcpResponse } from "@/server/mcp/formatters";
import { optionalMetaOutputSchema } from "@/server/mcp/output-schemas";
import { withMcpProjectAuth } from "@/server/mcp/project-auth";
import { projectIdSchema } from "@/server/mcp/schemas";
import { formatMcpTable } from "@/server/mcp/table";
import { startHere } from "@/shared/seo-tasks/startHere";
import { CHANNEL_BY_ID, changeOf, nextSteps } from "@/shared/channels/channels";

const readOnly = {
  readOnlyHint: true,
  openWorldHint: true,
  destructiveHint: false,
} as const;

const outputSchema = z.looseObject({ ...optionalMetaOutputSchema });

// ---------------------------------------------------------------------------
// get_bing_webmaster_performance
// ---------------------------------------------------------------------------

const bingInput = {
  projectId: projectIdSchema,
  days: z
    .union([z.literal(7), z.literal(28), z.literal(90)])
    .optional()
    .describe(
      "Window to read, against the same number of days before. Defaults to 28.",
    ),
  limit: z
    .number()
    .int()
    .min(1)
    .max(500)
    .optional()
    .describe(
      "Queries and pages to return, most clicks first. Defaults to 100.",
    ),
} as const;

function pct(now: number, before: number): string {
  if (before === 0) return now === 0 ? "0%" : "new";
  return `${Math.round(((now - before) / before) * 100)}%`;
}

function withCtr<T extends { clicks: number; impressions: number }>(list: T[]) {
  return list.map((r) => ({
    ...r,
    ctr:
      r.impressions > 0
        ? Math.round((r.clicks / r.impressions) * 1000) / 10
        : 0,
  }));
}

export const getBingWebmasterPerformanceTool = {
  name: "get_bing_webmaster_performance",
  config: {
    title: "Get Bing Webmaster performance",
    description:
      "Get what Bing shows for the project's site: clicks and impressions against the period before, plus the search queries and pages behind them with clicks, impressions and average position. Use it to find demand Google doesn't show (compare with get_search_console_performance), and for content gaps. Needs the Bing Webmaster key on the server. Uses no credits.",
    inputSchema: bingInput,
    outputSchema,
    annotations: readOnly,
  },
  handler: withMcpProjectAuth(
    async (args: z.infer<z.ZodObject<typeof bingInput>>, context) => {
      const meta = buildProjectMeta(
        context,
        args.projectId,
        `/p/${args.projectId}`,
      );
      const result = await BingService.getSummary(
        args.projectId,
        args.days ?? 28,
        args.limit ?? 100,
      );
      if (!result.connected || !result.summary) {
        return mcpResponse({
          text: result.connected
            ? "The project has no website set, so there is nothing to read from Bing."
            : "Bing Webmaster is not connected. Add BING_WEBMASTER_API_KEY to the server's settings.",
          meta,
          structuredContent: { ok: false, reason: "not_connected" },
        });
      }
      const { summary } = result;
      const queries = withCtr(summary.queries);
      const pages = withCtr(summary.pages);
      const columns = [
        { header: "Label", value: (r: (typeof queries)[number]) => r.label },
        { header: "Clicks", value: (r: (typeof queries)[number]) => r.clicks },
        {
          header: "Impressions",
          value: (r: (typeof queries)[number]) => r.impressions,
        },
        { header: "CTR %", value: (r: (typeof queries)[number]) => r.ctr },
        {
          header: "Position",
          value: (r: (typeof queries)[number]) => r.position,
        },
      ];
      const text =
        `Bing, last ${summary.days} days: ${summary.current.clicks} clicks (${pct(summary.current.clicks, summary.previous.clicks)}), ` +
        `${summary.current.impressions} impressions (${pct(summary.current.impressions, summary.previous.impressions)}) against the ${summary.days} days before.\n\n` +
        `Queries\n${formatMcpTable(queries, columns)}\n\nPages\n${formatMcpTable(pages, columns)}`;
      return mcpResponse({
        text,
        meta,
        structuredContent: {
          ok: true,
          days: summary.days,
          current: summary.current,
          previous: summary.previous,
          queries,
          pages,
        },
      });
    },
  ),
};

// ---------------------------------------------------------------------------
// get_ecommerce_channels
// ---------------------------------------------------------------------------

const projectOnly = { projectId: projectIdSchema } as const;

export const getEcommerceChannelsTool = {
  name: "get_ecommerce_channels",
  config: {
    title: "Get ecommerce channels",
    description:
      "Get how the store's product feeds are doing: Google Merchant Center, Bing Merchant Center and the other shopping channels, each with status, the monthly views, clicks, products approved and products disapproved, the change on last month, and what to do next. Google and Bing numbers are read automatically once connected. Uses no credits.",
    inputSchema: projectOnly,
    outputSchema,
    annotations: readOnly,
  },
  handler: withMcpProjectAuth(
    async (args: z.infer<z.ZodObject<typeof projectOnly>>, context) => {
      const data = await ChannelService.get(args.projectId);
      const channels = data.profiles.map((profile) => {
        const entries = sort(
          data.entries.filter((e) => e.channel === profile.channel),
          (a, b) => b.month.localeCompare(a.month),
        ).slice(0, 12);
        const latest = entries[0];
        return {
          channel: profile.channel,
          name: CHANNEL_BY_ID.get(profile.channel)?.name ?? profile.channel,
          status: profile.status,
          account: profile.account,
          note: profile.note,
          clicksChange: latest
            ? changeOf(data.entries, profile.channel, "clicks", latest.month)
            : null,
          months: entries,
        };
      });
      const next = nextSteps(data);
      const text =
        channels
          .map((c) => {
            const last = c.months[0];
            return `${c.name} (${c.status}): ${
              last
                ? `${last.month} views ${last.views ?? "n/a"}, clicks ${last.clicks ?? "n/a"}, approved ${last.items ?? "n/a"}, disapproved or with problems ${last.issues ?? "n/a"}`
                : "no numbers yet"
            }`;
          })
          .join("\n") +
        `\n\nWhat to do next:\n${next.map((n) => `- ${n.title}: ${n.detail}`).join("\n") || "- Nothing flagged."}`;
      return mcpResponse({
        text,
        meta: buildProjectMeta(
          context,
          args.projectId,
          `/p/${args.projectId}/ecommerce-dashboard`,
        ),
        structuredContent: { month: data.month, channels, next },
      });
    },
  ),
};

// ---------------------------------------------------------------------------
// get_page_scores
// ---------------------------------------------------------------------------

const pageScoreInput = {
  projectId: projectIdSchema,
  url: z
    .string()
    .url()
    .optional()
    .describe(
      "One page's URL, for its full scorecard. Leave out to list every scored page.",
    ),
  limit: z
    .number()
    .int()
    .min(1)
    .max(500)
    .optional()
    .describe("Pages to list, lowest score first. Defaults to 50."),
} as const;

export const getPageScoresTool = {
  name: "get_page_scores",
  config: {
    title: "Get page scores",
    description:
      "Score every page of the site out of 100 on the checks that decide whether it can rank and convert, with the change on a month ago and the single weakest check for each. Pass a url to get that page's full scorecard. Reads numbers already stored. Uses no credits.",
    inputSchema: pageScoreInput,
    outputSchema,
    annotations: readOnly,
  },
  handler: withMcpProjectAuth(
    async (args: z.infer<z.ZodObject<typeof pageScoreInput>>, context) => {
      const meta = buildProjectMeta(
        context,
        args.projectId,
        `/p/${args.projectId}/pages`,
      );
      if (args.url) {
        const detail = await PageScoreService.detail(args.projectId, args.url);
        return mcpResponse({
          text: JSON.stringify(detail, null, 2),
          meta,
          structuredContent: { detail },
        });
      }
      const result = await PageScoreService.list(args.projectId);
      const pages = result.pages.slice(0, args.limit ?? 50);
      const text =
        `${result.pages.length} pages scored, average ${result.summary.average ?? "n/a"}.\n` +
        formatMcpTable(pages, [
          { header: "Page", value: (p) => p.page },
          { header: "Score", value: (p) => p.score },
          { header: "Change", value: (p) => p.change },
          { header: "Weakest check", value: (p) => p.weakest?.label },
        ]);
      return mcpResponse({
        text,
        meta,
        structuredContent: {
          summary: result.summary,
          pages,
          trend: result.trend,
        },
      });
    },
  ),
};

// ---------------------------------------------------------------------------
// get_seo_action_plan
// ---------------------------------------------------------------------------

const planInput = {
  projectId: projectIdSchema,
  status: z
    .enum(["open", "doing", "done", "dismissed"])
    .optional()
    .describe(
      "Only tasks in this state, up to 50. Leave out, with limit, for the ten to do first.",
    ),
  limit: z
    .number()
    .int()
    .min(1)
    .max(200)
    .optional()
    .describe(
      "Return the full list instead of the short one, highest priority first.",
    ),
} as const;

export const getSeoActionPlanTool = {
  name: "get_seo_action_plan",
  config: {
    title: "Get SEO action plan",
    description:
      "Get the SEO jobs for the site: internal links, content, on-page, technical and local fixes, each with its id, evidence, steps, expected result, owner, due date, approval and status. With no status or limit it returns the ten worth doing first. autoResolved means a re-check stopped finding the problem, not that anyone did the work. Record progress with update_seo_task and new jobs with add_seo_task. Uses no credits.",
    inputSchema: planInput,
    outputSchema,
    annotations: readOnly,
  },
  handler: withMcpProjectAuth(
    async (args: z.infer<z.ZodObject<typeof planInput>>, context) => {
      const { tasks, snapshots, moneyPages } = await SeoTaskService.list(
        args.projectId,
      );
      const wanted = tasks.filter((t) =>
        args.status
          ? t.status === args.status
          : t.status === "open" || t.status === "doing",
      );
      const picked =
        args.status || args.limit
          ? sort(wanted, (a, b) => b.priority - a.priority).slice(
              0,
              args.limit ?? 50,
            )
          : startHere(wanted, moneyPages);
      const rows = picked.map(({ baseline: _baseline, ...task }) => task);
      const checked = snapshots.at(-1)?.day ?? null;
      const text =
        `${rows.length} of ${wanted.length} tasks${args.status ? ` (${args.status})` : " still to do"}. ` +
        `${checked ? `Last re-checked against the site ${checked}` : "Never re-checked against the site"}: opening the action plan in the app re-checks it.\n` +
        formatMcpTable(rows, [
          { header: "ID", value: (t) => t.id },
          { header: "Category", value: (t) => t.category },
          { header: "Task", value: (t) => t.title },
          { header: "Page", value: (t) => t.url },
          { header: "Est. clicks", value: (t) => t.estClicks },
          { header: "Status", value: (t) => t.status },
          { header: "Owner", value: (t) => t.assignee },
          { header: "Due", value: (t) => t.dueDate },
          { header: "Approval", value: (t) => t.approval },
        ]);
      return mcpResponse({
        text,
        meta: buildProjectMeta(
          context,
          args.projectId,
          `/p/${args.projectId}/action-plan`,
        ),
        structuredContent: {
          total: wanted.length,
          lastRechecked: checked,
          tasks: rows,
        },
      });
    },
  ),
};

// ---------------------------------------------------------------------------
// get_visibility_brief
// ---------------------------------------------------------------------------

const briefInput = {
  projectId: projectIdSchema,
  limit: z
    .number()
    .int()
    .min(1)
    .max(50)
    .optional()
    .describe("Actions to return. Defaults to 15."),
} as const;

const points = (list: Array<{ title: string; detail: string }>) =>
  list.map((p) => `- ${p.title}: ${p.detail}`).join("\n") || "- None.";

export const getVisibilityBriefTool = {
  name: "get_visibility_brief",
  config: {
    title: "Get visibility brief",
    description:
      "Start here. The week on one screen (three wins, three problems, three changes waiting for a person's approval), then one ranked list of what to do right now to win more visibility, clicks and sales, drawn from Google Search Console (low click-through and page-two queries), Bing (searches the site doesn't win, and demand Google never shows), the product feeds, and weak pages. Each action says why, the evidence, the clicks it could add, and which tool to open next. Also reports which data sources could and could not be read. Uses no credits.",
    inputSchema: briefInput,
    outputSchema,
    annotations: readOnly,
  },
  handler: withMcpProjectAuth(
    async (args: z.infer<z.ZodObject<typeof briefInput>>, context) => {
      const brief = await VisibilityBriefService.get({
        projectId: args.projectId,
        limit: args.limit ?? 15,
      });
      const text =
        `Wins\n${points(brief.week.wins)}\n\nProblems\n${points(brief.week.problems)}\n\n` +
        `Waiting for a person's approval (${brief.week.approvalsWaiting})\n${points(brief.week.approvals)}\n\n` +
        `Sources:\n${brief.sources.map((s) => `- ${s.name}: ${s.state}. ${s.note}`).join("\n")}\n\n` +
        `Do this now (${brief.actions.length} of ${brief.totalActions}):\n` +
        brief.actions
          .map(
            (a, i) =>
              `${i + 1}. ${a.title}${a.estClicks ? ` (about +${a.estClicks} clicks a month)` : ""}\n   ${a.evidence} Next: ${a.next}.`,
          )
          .join("\n") +
        (brief.openTasks === null
          ? ""
          : `\n\n${brief.openTasks} tasks are open in the action plan.`);
      return mcpResponse({
        text,
        meta: buildProjectMeta(context, args.projectId, `/p/${args.projectId}`),
        structuredContent: brief,
      });
    },
  ),
};
