import { z } from "zod";
import { SeoTaskService } from "@/server/features/seo-lab/services/SeoTaskService";
import { AppError } from "@/server/lib/errors";
import { buildProjectMeta } from "@/server/mcp/context";
import { mcpResponse } from "@/server/mcp/formatters";
import {
  looseObjectOutputSchema,
  optionalMetaOutputSchema,
} from "@/server/mcp/output-schemas";
import { withMcpProjectAuth } from "@/server/mcp/project-auth";
import { projectIdSchema } from "@/server/mcp/schemas";
import type { StoredTask } from "@/shared/seo-tasks/types";
import {
  addSeoTaskSchema,
  taskDetailsSchema,
  updateSeoTaskSchema,
} from "@/types/schemas/seoTasks";

const outputSchema = z.looseObject({
  task: looseObjectOutputSchema,
  ...optionalMetaOutputSchema,
});

const writes = {
  readOnlyHint: false,
  openWorldHint: false,
  destructiveHint: false,
} as const;

const details = {
  assignee: taskDetailsSchema.shape.assignee.describe(
    "Who is on it: a teammate's name, or your own as an agent. Null clears it.",
  ),
  dueDate: taskDetailsSchema.shape.dueDate.describe(
    "YYYY-MM-DD. Null clears it.",
  ),
  proposal: taskDetailsSchema.shape.proposal.describe(
    "The exact change you want to make, for a person to approve: old and new wording, or what the new page says.",
  ),
  draftUrl: taskDetailsSchema.shape.draftUrl.describe(
    "Link to the unpublished draft in WordPress, Shopify or a document.",
  ),
} as const;

function respond(
  text: string,
  task: StoredTask | null,
  context: Parameters<typeof buildProjectMeta>[0],
  projectId: string,
) {
  if (!task) throw new AppError("NOT_FOUND", "That task is gone.");
  const { baseline: _baseline, ...shown } = task;
  return mcpResponse({
    text,
    meta: buildProjectMeta(context, projectId, `/p/${projectId}/action-plan`),
    structuredContent: { task: shown },
  });
}

const addInput = {
  projectId: projectIdSchema,
  title: addSeoTaskSchema.shape.title.describe("What needs doing."),
  detail: addSeoTaskSchema.shape.detail
    .optional()
    .describe("Why it matters, with the evidence."),
  steps: addSeoTaskSchema.shape.steps.optional(),
  category: addSeoTaskSchema.shape.category,
  url: addSeoTaskSchema.shape.url
    .optional()
    .describe("The page to change, so the before and after can be measured."),
  priority: addSeoTaskSchema.shape.priority
    .optional()
    .describe("0 to 100. Defaults to 60."),
  ...details,
} as const;

export const addSeoTaskTool = {
  name: "add_seo_task",
  config: {
    title: "Add SEO task",
    description:
      "Add a job to the project's SEO action plan, with an owner, a due date and, if a person should agree first, the proposed change. Check get_seo_action_plan first so you don't add one that's there. Uses no credits.",
    inputSchema: addInput,
    outputSchema,
    annotations: writes,
  },
  handler: withMcpProjectAuth(
    async (args: z.infer<z.ZodObject<typeof addInput>>, context) => {
      const { projectId } = args;
      const added = await SeoTaskService.addManual({
        projectId,
        title: args.title,
        detail: args.detail ?? "",
        steps: args.steps ?? [],
        category: args.category,
        url: args.url ?? null,
        priority: args.priority ?? 60,
      });
      const task =
        added &&
        (await SeoTaskService.updateFromAgent({
          projectId,
          id: added.id,
          details: taskDetailsSchema.parse(args),
        }));
      return respond(
        `Added task ${added?.id}: ${args.title}${task?.approval === "requested" ? ". It is waiting for a person to approve it in the action plan." : ""}`,
        task,
        context,
        projectId,
      );
    },
  ),
};

const updateInput = {
  projectId: projectIdSchema,
  taskId: z.string().min(1).describe("The task's id from get_seo_action_plan."),
  status: updateSeoTaskSchema.shape.status
    .optional()
    .describe(
      "doing when you start; done only once the change is live on the site.",
    ),
  ...details,
} as const;

export const updateSeoTaskTool = {
  name: "update_seo_task",
  config: {
    title: "Update SEO task",
    description:
      "Record progress on a job in the SEO action plan: its status, owner, due date, proposed change or draft link. A new proposal or draft asks a person to approve it in the app, and the task can't be marked done until they do. You can't approve it yourself. Marking a task done saves the page's numbers that day and measures them again after 28 days. Uses no credits.",
    inputSchema: updateInput,
    outputSchema,
    annotations: writes,
  },
  handler: withMcpProjectAuth(
    async (args: z.infer<z.ZodObject<typeof updateInput>>, context) => {
      const task = await SeoTaskService.updateFromAgent({
        projectId: args.projectId,
        id: args.taskId,
        status: args.status,
        details: taskDetailsSchema.parse(args),
      });
      return respond(
        `${task?.title}: ${task?.status}${task?.approval ? `, approval ${task.approval}` : ""}.`,
        task,
        context,
        args.projectId,
      );
    },
  ),
};
