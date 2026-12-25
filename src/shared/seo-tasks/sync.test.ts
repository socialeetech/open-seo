import { describe, expect, it } from "vitest";
import { totalsOf } from "./summary";
import { planSync, type ExistingTask } from "./sync";
import type { StoredTask, TaskDraft } from "./types";

const draft = (key: string, over: Partial<TaskDraft> = {}): TaskDraft => ({
  key,
  category: "onpage",
  type: "t",
  source: "site",
  title: key,
  detail: "",
  steps: [],
  evidence: [],
  expect: "",
  url: null,
  query: null,
  priority: 50,
  estClicks: null,
  ...over,
});
const saved = (
  key: string,
  over: Partial<ExistingTask> = {},
): ExistingTask => ({
  id: `id-${key}`,
  key,
  status: "open",
  doneAt: null,
  source: "site",
  autoResolved: false,
  ...over,
});
const NOW = new Date("2026-12-13T00:00:00Z");
const plan = (input: {
  existing?: ExistingTask[];
  drafts?: TaskDraft[];
  detected?: string[];
  sources?: Array<"gsc" | "site" | "audit">;
}) =>
  planSync({
    existing: input.existing ?? [],
    drafts: input.drafts ?? [],
    detectedKeys: new Set(
      input.detected ?? input.drafts?.map((d) => d.key) ?? [],
    ),
    completeSources: new Set(input.sources ?? ["site", "gsc", "audit"]),
    now: NOW,
  });

describe("planSync", () => {
  it("adds new problems and refreshes ones already open", () => {
    const out = plan({
      existing: [saved("a")],
      drafts: [draft("a"), draft("b")],
    });
    expect(out.insert.map((d) => d.key)).toEqual(["b"]);
    expect(out.refresh.map((r) => r.id)).toEqual(["id-a"]);
    expect(out.resolve).toEqual([]);
  });

  it("closes a task whose problem has gone", () => {
    const out = plan({
      existing: [saved("a"), saved("b")],
      drafts: [draft("a")],
    });
    expect(out.resolve).toEqual(["id-b"]);
  });

  it("does not close anything from a source that wasn't read in full", () => {
    const out = plan({
      existing: [saved("g", { source: "gsc" }), saved("s", { source: "site" })],
      drafts: [],
      sources: ["site"],
    });
    expect(out.resolve).toEqual(["id-s"]);
  });

  it("keeps a task open when it was only cut from the list for size", () => {
    const out = plan({ existing: [saved("a")], drafts: [], detected: ["a"] });
    expect(out.resolve).toEqual([]);
  });

  it("lets the caller hold a reopen back", () => {
    const done = saved("a", { status: "done", doneAt: "2026-12-01T00:00:00Z" });
    const out = planSync({
      existing: [done],
      drafts: [draft("a")],
      detectedKeys: new Set(["a"]),
      completeSources: new Set(),
      now: NOW,
      canReopen: () => false,
    });
    expect(out.refresh).toEqual([]);
  });

  it("reopens a done task that's still found after three days, not before", () => {
    const old = saved("a", { status: "done", doneAt: "2026-12-01T00:00:00Z" });
    const fresh = saved("b", {
      status: "done",
      doneAt: "2026-12-12T00:00:00Z",
    });
    const out = plan({
      existing: [old, fresh],
      drafts: [draft("a"), draft("b")],
    });
    expect(out.refresh).toEqual([
      expect.objectContaining({ id: "id-a", reopen: true }),
    ]);
  });

  it("drops a withdrawn idea without calling it done, and brings it back if it returns", () => {
    const dropped = planSync({
      existing: [saved("idea", { source: "gsc" })],
      drafts: [],
      detectedKeys: new Set(),
      completeSources: new Set(["site"]),
      withdrawnKeys: new Set(["idea"]),
      now: NOW,
    });
    expect(dropped.withdraw).toEqual(["id-idea"]);
    expect(dropped.resolve).toEqual([]);

    const back = plan({
      existing: [saved("idea", { status: "dismissed", autoResolved: true })],
      drafts: [draft("idea")],
    });
    expect(back.refresh).toEqual([
      expect.objectContaining({ id: "id-idea", reopen: true }),
    ]);
  });

  it("leaves tasks a person dismissed alone", () => {
    const out = plan({
      existing: [saved("a", { status: "dismissed" })],
      drafts: [draft("a")],
    });
    expect(out.insert).toEqual([]);
    expect(out.refresh).toEqual([]);
    expect(out.resolve).toEqual([]);
  });
});

describe("totalsOf", () => {
  const stored = (over: Partial<StoredTask>): StoredTask => ({
    ...draft("x"),
    id: "i",
    status: "open",
    autoResolved: false,
    baseline: null,
    assignee: null,
    dueDate: null,
    proposal: null,
    approval: null,
    draftUrl: null,
    createdAt: "",
    doneAt: null,
    ...over,
  });
  it("counts by status and adds up the click potential of what's left", () => {
    const totals = totalsOf([
      stored({ estClicks: 30 }),
      stored({ status: "doing", category: "links", estClicks: 12 }),
      stored({ status: "done", autoResolved: true, estClicks: 99 }),
      stored({ status: "done" }),
      stored({ status: "dismissed", estClicks: 500 }),
    ]);
    expect(totals).toMatchObject({
      open: 1,
      doing: 1,
      done: 1,
      autoVerified: 1,
      potentialClicks: 42,
    });
    expect(totals.byCategory).toEqual({ onpage: 1, links: 1 });
  });
});
