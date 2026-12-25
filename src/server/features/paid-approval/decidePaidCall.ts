import { z } from "zod";
import { estimateCost } from "@/server/features/ai-visibility/services/aiVisibilityCost";
import { PaidApprovalRepository } from "@/server/features/paid-approval/PaidApprovalRepository";
import { describeError } from "@/server/lib/errors";
import { buildCacheKey } from "@/server/lib/r2-cache";
import {
  saveAiTrackerSchema,
  setAiScheduleSchema,
} from "@/types/schemas/ai-visibility";

const DAY = 86_400_000;
/** Long enough to repeat a call whose answer got lost, or that is still running. */
const APPROVAL_LASTS_MS = DAY;
/** After this long an agent may ask for the same thing again. */
const DECLINE_LASTS_MS = 7 * DAY;
const MAX_ARGS_CHARS = 500;
const WAITING =
  "Nothing was spent. A person has to approve this in the project's action plan first. Tell them, carry on with free data (Search Console, Analytics, Bing, the site itself), and make the same call again with the same arguments once they have.";

const RECURRING = new Set([
  "set_rank_tracker_schedule",
  "add_rank_tracking_keywords",
]);

const money = (usd: number) =>
  usd < 0.01 ? "less than 1 US cent" : `up to $${usd.toFixed(2)}`;

const patchSchema = saveAiTrackerSchema.omit({ projectId: true });
const scheduleSchema = setAiScheduleSchema.pick({ scheduleInterval: true });

/** What AI tracking would cost once these arguments are saved. */
async function aiTrackingCost(
  tool: string,
  projectId: string,
  args: Record<string, unknown>,
): Promise<string> {
  const unknown =
    "This can switch on weekly paid AI checks. The price depends on how many prompts are saved, so ask the agent for an estimate.";
  try {
    const input =
      tool === "save_ai_visibility_tracker"
        ? { projectId, patch: patchSchema.parse(args) }
        : tool === "set_ai_visibility_schedule"
          ? { projectId, ...scheduleSchema.parse(args) }
          : null;
    if (!input) return unknown;
    const cost = await estimateCost(input);
    return `AI tracking then costs ${money(cost.costUsd)} per check, ${money(cost.monthlyCostUsd)} a month on a ${cost.scheduleInterval} schedule.`;
  } catch (error) {
    console.warn("[paid-approval] no estimate:", describeError(error));
    return unknown;
  }
}

async function costText(
  tool: string,
  projectId: string,
  args: Record<string, unknown>,
  usd: number | "unknown",
) {
  if (usd === "unknown") return aiTrackingCost(tool, projectId, args);
  return RECURRING.has(tool)
    ? `It costs ${money(usd)} each time it runs, and it repeats on a schedule.`
    : `It costs ${money(usd)} for each paid lookup it makes, on your DataForSEO account.`;
}

/** A plain string, or the wording inside a prompt or search object. */
const namedSchema = z.union([
  z.string(),
  z.object({ text: z.string() }).transform((o) => o.text),
  z.object({ keyword: z.string() }).transform((o) => o.keyword),
]);

/** The call's settings as a person would read them. */
function readable(args: Record<string, unknown>): string {
  const text = Object.entries(args)
    .filter(([, value]) => value !== undefined)
    .map(([name, value]) => {
      const label = name.replace(/([A-Z])/g, " $1").toLowerCase();
      const items = (Array.isArray(value) ? value : [value]).map(
        (item: unknown) =>
          namedSchema.safeParse(item).data ?? JSON.stringify(item),
      );
      return `${label}: ${items.join(", ")}`;
    })
    .join("; ");
  return text.length > MAX_ARGS_CHARS
    ? `${text.slice(0, MAX_ARGS_CHARS)}...`
    : text;
}

const age = (iso: string) => Date.now() - new Date(iso).getTime();

/** Why the call may not go ahead, or null when a person has approved it. */
export async function decidePaidCall(
  tool: string,
  args: Record<string, unknown>,
  usd: number | "unknown",
): Promise<string | null> {
  const { projectId, ...shown } = args;
  if (typeof projectId !== "string")
    return "This call costs money, and there is no project whose owner could approve it.";
  const key = await buildCacheKey("paid", { tool, ...args });
  const saved = await PaidApprovalRepository.get(projectId, key);
  if (saved?.approval === "approved") {
    if (saved.doneAt === null) {
      await PaidApprovalRepository.markUsed(projectId, key);
      return null;
    }
    if (age(saved.doneAt) < APPROVAL_LASTS_MS) return null;
  }
  if (saved?.approval === "requested" && saved.status === "open")
    return WAITING;
  if (saved?.approval === "declined" && age(saved.updatedAt) < DECLINE_LASTS_MS)
    return "A person declined this paid call. Nothing was spent. Use free data instead.";
  const name = tool.replaceAll("_", " ");
  await PaidApprovalRepository.ask({
    projectId,
    key,
    title: `Allow a paid call: ${name}`,
    proposal: `An agent wants to run "${name}" (${readable(shown)}). ${await costText(tool, projectId, args, usd)} Approving allows this exact call for a day.`,
  });
  return WAITING;
}
