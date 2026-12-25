import { z } from "zod";
import { ProjectService } from "@/server/features/projects/services/ProjectService";
import { buildProjectMeta } from "@/server/mcp/context";
import { mcpResponse } from "@/server/mcp/formatters";
import { optionalMetaOutputSchema } from "@/server/mcp/output-schemas";
import { withMcpProjectAuth } from "@/server/mcp/project-auth";
import { projectIdSchema } from "@/server/mcp/schemas";

const inputSchema = {
  projectId: projectIdSchema,
  parentProjectId: z
    .string()
    .min(1)
    .nullable()
    .describe(
      "The bigger project this one is a branch of, or null to make it stand alone.",
    ),
} as const;

export const setProjectParentTool = {
  name: "set_project_parent",
  config: {
    title: "Set project parent",
    description:
      "File a project under a bigger one, for a location or branch that shares a website or brand. A branch keeps its own data, and get_project_context fills its empty sections from the parent. One level deep. Uses no credits. Get both ids from list_projects.",
    inputSchema,
    outputSchema: z.looseObject({
      projectId: z.string(),
      parentProjectId: z.string().nullable(),
      ...optionalMetaOutputSchema,
    }),
    annotations: {
      readOnlyHint: false,
      openWorldHint: false,
      destructiveHint: false,
    },
  },
  handler: withMcpProjectAuth(
    async (args: z.infer<z.ZodObject<typeof inputSchema>>, context) => {
      await ProjectService.setProjectParent(
        context.auth,
        args.projectId,
        args.parentProjectId,
      );
      return mcpResponse({
        text: args.parentProjectId
          ? `${context.project.name} is now a branch of ${args.parentProjectId}.`
          : `${context.project.name} stands alone.`,
        meta: buildProjectMeta(
          context,
          args.projectId,
          `/p/${args.projectId}/settings`,
        ),
        structuredContent: {
          projectId: args.projectId,
          parentProjectId: args.parentProjectId,
        },
      });
    },
  ),
};
