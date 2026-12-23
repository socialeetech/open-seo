import { z } from "zod";
import { AiAnswerTargetService } from "@/server/features/ai-answers/services/AiAnswerTargetService";
import { buildProjectMeta } from "@/server/mcp/context";
import { mcpResponse } from "@/server/mcp/formatters";
import { optionalMetaOutputSchema } from "@/server/mcp/output-schemas";
import { withMcpProjectAuth } from "@/server/mcp/project-auth";
import { projectIdSchema } from "@/server/mcp/schemas";
import { ENGINE_LEANS } from "@/shared/ai-answers/targets";

const input = {
  projectId: projectIdSchema,
  limit: z
    .number()
    .int()
    .min(1)
    .max(50)
    .optional()
    .describe("Questions to return. Defaults to 15."),
} as const;

const STATE_TEXT = {
  no_page: "no page answers it",
  not_ranking: "a page exists but ranks below page one",
  weak_answer: "ranks, but the page is not easy to quote",
  winning: "already winning",
} as const;

function change(now: number, before: number | undefined): string {
  if (before === undefined) return "no earlier month to compare";
  if (before === 0) return now === 0 ? "no change" : "new";
  return `${Math.round(((now - before) / before) * 100)}% on the month before`;
}

export const getAiAnswerTargetsTool = {
  name: "get_ai_answer_targets",
  config: {
    title: "Get AI answer targets",
    description:
      "Get the questions, best-of lists and comparisons that people search for and AI tools (ChatGPT, Perplexity, Gemini, Copilot) answer too, ranked by what is worth winning. Each says whether no page answers it, a page ranks too low, or the page ranks but is hard to quote, and lists the exact fixes for that page. Also says which other places to get each answer onto (lists, Reddit, YouTube) and what each AI tool reads. Also reports crawlers that robots.txt shuts out, the IndexNow and sitemap state, visits already coming from AI tools, and answer-style search demand against the month before. Use it to decide what to write or fix to get mentioned by AI tools. Uses no credits.",
    inputSchema: input,
    outputSchema: z.looseObject({ ...optionalMetaOutputSchema }),
    annotations: {
      readOnlyHint: true,
      openWorldHint: true,
      destructiveHint: false,
    },
  },
  handler: withMcpProjectAuth(
    async (args: z.infer<z.ZodObject<typeof input>>, context) => {
      const result = await AiAnswerTargetService.get({
        projectId: args.projectId,
        limit: args.limit ?? 15,
        withPageChecks: true,
      });
      const { demand } = result;
      const lines = [
        `Sources:\n${result.sources.map((s) => `- ${s.name}: ${s.state}. ${s.note}`).join("\n")}`,
        result.siteBlockers.length > 0
          ? `Fix first (nothing else works until these are):\n${result.siteBlockers.map((b) => `- ${b}`).join("\n")}`
          : "",
        `Answer-style demand, last 28 days: ${demand.now.queries} questions and lists, ${demand.now.impressions} impressions (${change(demand.now.impressions, demand.before?.impressions)}).`,
        result.aiVisits
          ? `Visits from AI tools: ${result.aiVisits.total}${result.aiVisits.sources.length > 0 ? ` (${result.aiVisits.sources.map((s) => `${s.source} ${s.sessions}`).join(", ")})` : ""}.`
          : "",
        `What each AI tool reads:\n${ENGINE_LEANS.map((e) => `- ${e.engine}: ${e.leans}`).join("\n")}`,
        `Worth winning (${result.targets.length} of ${result.totalTargets}):\n` +
          result.targets
            .map(
              (t, i) =>
                `${i + 1}. "${t.prompt}" - ${STATE_TEXT[t.state]}. ${t.impressions} impressions${t.position === null ? "" : `, position ${Math.round(t.position)}`}${t.page ? `, page ${t.page}` : ""}.` +
                (t.fixes.length > 0 ? `\n   Fix: ${t.fixes.join(" ")}` : "") +
                `\n   Also get it on: ${t.publishOn.join(" ")}`,
            )
            .join("\n"),
      ];
      return mcpResponse({
        text: lines.filter(Boolean).join("\n\n"),
        meta: buildProjectMeta(context, args.projectId, `/p/${args.projectId}`),
        structuredContent: { ...result, engines: ENGINE_LEANS },
      });
    },
  ),
};
