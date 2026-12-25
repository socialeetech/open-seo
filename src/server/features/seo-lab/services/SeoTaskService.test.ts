import { beforeEach, describe, expect, it, vi } from "vitest";
import type { executeInBatches } from "@/db/runBatch";
import { SeoTaskRepository } from "@/server/features/seo-lab/repositories/SeoTaskRepository";
import { SeoTaskService } from "./SeoTaskService";

const { testDb } = await vi.hoisted(async () => {
  const { createAiVisibilityTestDb } =
    await import("@/server/features/ai-visibility/aiVisibilityTestDb");
  return { testDb: await createAiVisibilityTestDb() };
});
vi.mock("cloudflare:workers", () => ({ env: { DATABASE_PROVIDER: "d1" } }));
vi.mock("@/db", () => ({ db: testDb.db }));
vi.mock("@/db/runBatch", () => ({
  executeInBatches: (
    items: unknown[],
    build: Parameters<typeof executeInBatches<unknown>>[1],
  ) => testDb.runBatch((tx) => items.map((item) => build(tx, item))),
}));

const add = async () => {
  const task = await SeoTaskService.addManual({
    projectId: "project",
    title: "Rewrite the title",
    detail: "",
    steps: [],
    category: "onpage",
    url: null,
    priority: 60,
  });
  if (!task) throw new Error("The task was not saved.");
  return { projectId: "project", id: task.id };
};

beforeEach(() => testDb.seedProject());

describe("tasks an agent works on", () => {
  it("can't be finished until a person approves the change", async () => {
    const task = await add();
    await SeoTaskService.updateFromAgent({
      ...task,
      status: "doing",
      details: { assignee: "Claude", proposal: "New title: Acme shoes" },
    });
    const finish = () =>
      SeoTaskService.updateFromAgent({ ...task, status: "done", details: {} });
    await expect(finish()).rejects.toThrow("waiting for a person to approve");

    await SeoTaskService.decide(task.projectId, task.id, "approved");
    expect(await finish()).toMatchObject({
      status: "done",
      approval: "approved",
      assignee: "Claude",
      autoResolved: false,
    });
  });

  it("need a fresh approval when the change is different", async () => {
    const task = await add();
    const propose = (proposal: string) =>
      SeoTaskService.updateFromAgent({ ...task, details: { proposal } });
    await propose("First wording");
    await SeoTaskService.decide(task.projectId, task.id, "approved");

    expect(await propose("First wording")).toMatchObject({
      approval: "approved",
    });
    expect(await propose("Second wording")).toMatchObject({
      approval: "requested",
    });
  });

  it("can't be reached from another project", async () => {
    const { id } = await add();
    await expect(
      SeoTaskService.updateFromAgent({
        projectId: "other",
        id,
        status: "done",
        details: {},
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("withdrawProfileTasks", () => {
  it("clears only that location's open profile and review tasks", async () => {
    const base = {
      category: "local" as const,
      type: "local-profile",
      title: "t",
      detail: "",
      steps: [],
      evidence: [],
      expect: "",
      url: null,
      query: null,
      priority: 50,
      estClicks: null,
    };
    await SeoTaskService.sync({
      projectId: "project",
      drafts: [
        { ...base, key: "local:a:gbp:category", source: "gbp" },
        { ...base, key: "local:a:reviews:low", source: "reviews" },
        { ...base, key: "local:a:map:weak", source: "local" },
        { ...base, key: "local:b:gbp:category", source: "gbp" },
      ],
      detectedKeys: [],
      completeSources: [],
      gsc: null,
    });

    await SeoTaskRepository.withdrawProfileTasks("project", "a");

    const { tasks } = await SeoTaskService.list("project");
    const open = tasks.filter((t) => t.status === "open").map((t) => t.key);
    expect(new Set(open)).toEqual(
      new Set(["local:a:map:weak", "local:b:gbp:category"]),
    );
  });
});
