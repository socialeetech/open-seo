import { AsyncLocalStorage } from "node:async_hooks";
import type { CallToolResult } from "@modelcontextprotocol/server";
import { z } from "zod";
import { AppError } from "@/server/lib/errors";
import { isHostedServerAuthMode } from "@/server/lib/runtime-env";
import { providerUsdForCredits } from "@/shared/billing";

// On an own install DataForSEO bills the owner directly, so an agent can't
// spend on its own. Its first paid step files a request in the action plan and
// stops; once a person approves, the same call goes through. Cached and free
// reads never get here. People using the app and schedules they set up
// themselves aren't agent calls, so they pass.

type AgentCall = {
  tool: string;
  args: Record<string, unknown>;
  /** Why the call may not spend, or null when it may. Asked once per call. */
  answer: Promise<string | null> | null;
};

const agentCalls = new AsyncLocalStorage<AgentCall>();

const argsSchema = z.record(z.string(), z.unknown());
const commitmentSchema = z.object({
  scheduleInterval: z.string().optional(),
  enabled: z.boolean().optional(),
  runLighthouse: z.boolean().optional(),
  suggestedTopics: z.array(z.unknown()).optional(),
  maxCostUsd: z.number().optional(),
  maxCostCredits: z.number().optional(),
  maxEstimatedScheduledCheckCredits: z.number().optional(),
});

/**
 * Tools that start paid work which runs later, outside the call, where nothing
 * could ask any more. The ceiling in USD, "unknown", or null when these
 * arguments commit to nothing.
 */
function committedSpend(
  tool: string,
  args: Record<string, unknown>,
): number | "unknown" | null {
  const parsed = commitmentSchema.safeParse(args);
  if (!parsed.success) return null;
  const a = parsed.data;
  switch (tool) {
    case "run_rank_tracker":
      return providerUsdForCredits(a.maxCostCredits ?? 0);
    case "set_rank_tracker_schedule":
    case "add_rank_tracking_keywords":
      // Without the ceiling the tool only quotes the price.
      return a.scheduleInterval === "manual" ||
        a.maxEstimatedScheduledCheckCredits === undefined
        ? null
        : providerUsdForCredits(a.maxEstimatedScheduledCheckCredits);
    case "run_ai_visibility_check":
      return a.maxCostUsd ?? "unknown";
    case "set_ai_visibility_schedule":
      return a.enabled ? "unknown" : null;
    // Saving a first tracker switches on weekly paid checks.
    case "save_ai_visibility_tracker":
    case "complete_ai_research_setup":
      return "unknown";
    case "save_project_website_setup":
      return a.suggestedTopics?.length ? "unknown" : null;
    case "run_site_audit":
      // Ten pages at half a cent.
      return a.runLighthouse ? 0.05 : null;
    default:
      return null;
  }
}

/** Stops an agent's call before it spends money nobody has approved. */
export async function requirePaidApproval(usd: number | "unknown") {
  const call = agentCalls.getStore();
  if (!call) return;
  // Loaded only here: this module is imported by every paid client, and most
  // calls never need the database for it.
  call.answer ??= import("@/server/features/paid-approval/decidePaidCall").then(
    (m) => m.decidePaidCall(call.tool, call.args, usd),
  );
  const refusal = await call.answer;
  if (refusal !== null) throw new AppError("FORBIDDEN", refusal);
}

/** Runs one agent tool call under the rule above. */
export async function withPaidApproval(
  tool: string,
  args: unknown,
  run: () => CallToolResult | Promise<CallToolResult>,
): Promise<CallToolResult> {
  if (await isHostedServerAuthMode()) return run();
  const parsed = argsSchema.safeParse(args);
  const call: AgentCall = {
    tool,
    args: parsed.success ? parsed.data : {},
    answer: null,
  };
  return agentCalls.run(call, async () => {
    const committed = committedSpend(tool, call.args);
    if (committed !== null) await requirePaidApproval(committed);
    const result = await run();
    // A tool may carry on without the paid part, or report it as a plain
    // failure. Say why either way.
    const refusal = await call.answer;
    return refusal
      ? {
          ...result,
          content: [...result.content, { type: "text", text: refusal }],
        }
      : result;
  });
}
