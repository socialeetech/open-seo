import { describe, expect, it } from "vitest";
import type { Row } from "@/shared/seo-plan/types";
import type { StoredTask } from "./types";
import { weeklyBrief } from "./weekly";

const task = (id: string, over: Partial<StoredTask>): StoredTask => ({
  id,
  key: id,
  category: "onpage",
  type: "snippet",
  source: "gsc",
  title: id,
  detail: "",
  steps: [],
  evidence: [],
  expect: "",
  url: null,
  query: null,
  priority: 50,
  estClicks: null,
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
const row = (page: string, clicks: number): Row => ({
  query: "q",
  page,
  clicks,
  impressions: 1000,
  position: 5,
});
const range = { start: "2026-11-25", end: "2026-12-22" };
const now = new Date("2026-12-25T00:00:00Z");
const url = "https://x.com/a/";
const changed = (doneAt: string) =>
  task("New title", {
    status: "done",
    url,
    doneAt,
    baseline: { clicks: 10, impressions: 900, position: 6, ...range },
  });

describe("weeklyBrief", () => {
  it("credits a finished task only after a full 28 days of data", () => {
    const brief = (doneAt: string) =>
      weeklyBrief({
        tasks: [changed(doneAt)],
        search: { rows: [row(url, 40)], previous: [row(url, 40)], range },
        reconnect: [],
        now,
      });
    const [win] = brief("2026-11-20T00:00:00Z").wins;
    expect(win?.title).toBe("New title");
    expect(win?.detail).toContain("Up 30 clicks");
    expect(brief("2026-12-05T00:00:00Z").wins).toEqual([]);
  });

  it("leads with what is broken, then late work, and lists what needs a yes", () => {
    const brief = weeklyBrief({
      tasks: [
        task("late", { dueDate: "2026-12-20", assignee: "Asha" }),
        task("ask", { approval: "requested", proposal: "Old to new" }),
        task("gone", {
          status: "done",
          autoResolved: true,
          doneAt: now.toISOString(),
        }),
      ],
      search: null,
      reconnect: ["Search Console"],
      now,
    });
    expect(brief.problems.map((p) => p.title)).toEqual([
      "Reconnect Search Console",
      "Overdue: late",
    ]);
    expect(brief.approvals).toEqual([
      expect.objectContaining({ taskId: "ask", detail: "Old to new" }),
    ]);
    // Closed by a re-check, so nobody finished it.
    expect(brief.wins).toEqual([]);
  });
});
