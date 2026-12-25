import type { CallToolResult } from "@modelcontextprotocol/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SeoTaskRepository } from "@/server/features/seo-lab/repositories/SeoTaskRepository";
import { requirePaidApproval, withPaidApproval } from "./paidApproval";

const mocks = vi.hoisted(() => ({ hosted: vi.fn() }));
const testDb = await vi.hoisted(async () => {
  const { createAiVisibilityTestDb } =
    await import("@/server/features/ai-visibility/aiVisibilityTestDb");
  return createAiVisibilityTestDb();
});
vi.mock("cloudflare:workers", () => ({ env: {}, waitUntil: vi.fn() }));
vi.mock("@/db", () => ({ db: testDb.db }));
vi.mock("@/server/lib/runtime-env", () => ({
  isHostedServerAuthMode: mocks.hosted,
  getOptionalEnvValue: async () => undefined,
}));

const provider = vi.fn();
const ok: CallToolResult = { content: [{ type: "text", text: "rows" }] };

/** An agent's call to a tool whose one paid step reaches the provider. */
const call = (keyword = "sleeves") =>
  withPaidApproval(
    "get_serp_results",
    { projectId: "project", queries: [keyword] },
    async () => {
      await requirePaidApproval(0.004);
      provider();
      return ok;
    },
  );

const answer = async (approval: "approved" | "declined") => {
  for (const task of await SeoTaskRepository.list("project"))
    await SeoTaskRepository.decide(
      "project",
      task.id,
      approval,
      new Date().toISOString(),
    );
};

beforeEach(async () => {
  mocks.hosted.mockResolvedValue(false);
  await testDb.seedProject();
});

describe("paid approval", () => {
  it("files one request and spends nothing until a person approves", async () => {
    await expect(call()).rejects.toThrow("Nothing was spent");
    await expect(call()).rejects.toThrow("Nothing was spent");
    expect(provider).not.toHaveBeenCalled();
    const tasks = await SeoTaskRepository.list("project");
    expect(tasks).toHaveLength(1);
    expect(tasks[0]).toMatchObject({ approval: "requested", status: "open" });
    expect(tasks[0]?.proposal).toContain("(queries: sleeves)");
    expect(tasks[0]?.proposal).toContain("less than 1 US cent");
  });

  it("lets through the approved call, a repeat of it, and nothing else", async () => {
    await expect(call()).rejects.toThrow();
    await answer("approved");
    await expect(call()).resolves.toEqual(ok);
    await expect(call()).resolves.toEqual(ok);
    await expect(call("gloves")).rejects.toThrow("Nothing was spent");
    expect(provider).toHaveBeenCalledTimes(2);
  });

  it("asks again once the approval has run out", async () => {
    await expect(call()).rejects.toThrow();
    await answer("approved");
    await call();
    await testDb.client.execute(
      "UPDATE seo_tasks SET done_at = '2020-01-01T00:00:00.000Z'",
    );
    await expect(call()).rejects.toThrow("Nothing was spent");
    const [task] = await SeoTaskRepository.list("project");
    expect(task).toMatchObject({ approval: "requested", status: "open" });
  });

  it("doesn't ask again right after a no", async () => {
    await expect(call()).rejects.toThrow();
    await answer("declined");
    await expect(call()).rejects.toThrow("declined");
    const [task] = await SeoTaskRepository.list("project");
    expect(task?.approval).toBe("declined");
  });

  it("asks before work that would spend later, outside the call", async () => {
    const run = vi.fn(async () => ok);
    const schedule = (args: Record<string, unknown>) =>
      withPaidApproval(
        "set_rank_tracker_schedule",
        { projectId: "project", ...args },
        run,
      );
    await expect(
      schedule({
        scheduleInterval: "weekly",
        maxEstimatedScheduledCheckCredits: 50,
      }),
    ).rejects.toThrow("Nothing was spent");
    expect(run).not.toHaveBeenCalled();
    // Asking for the price and switching checks off cost nothing.
    await schedule({ scheduleInterval: "weekly" });
    await schedule({ scheduleInterval: "manual" });
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("asks before a first AI tracker, which starts weekly paid checks", async () => {
    const run = vi.fn(async () => ok);
    await expect(
      withPaidApproval(
        "save_ai_visibility_tracker",
        {
          projectId: "project",
          prompts: [{ text: "Best arm sleeves?" }],
        },
        run,
      ),
    ).rejects.toThrow("Nothing was spent");
    expect(run).not.toHaveBeenCalled();
    const [task] = await SeoTaskRepository.list("project");
    expect(task?.proposal).toMatch(/per check, .* a month on a weekly/);
  });

  it("leaves people and hosted accounts alone", async () => {
    await expect(requirePaidApproval(1)).resolves.toBeUndefined();
    mocks.hosted.mockResolvedValue(true);
    await expect(call()).resolves.toEqual(ok);
  });
});
