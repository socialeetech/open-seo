import { describe, expect, it } from "vitest";
import { effortOf, startHere } from "./startHere";
import type { StoredTask } from "./types";

const task = (id: string, over: Partial<StoredTask>): StoredTask => ({
  id,
  key: id,
  category: "content",
  type: "refresh",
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
  createdAt: "2026-12-18T00:00:00Z",
  doneAt: null,
  ...over,
});

describe("startHere", () => {
  it("favours quick jobs of similar value and spreads categories", () => {
    const tasks = [
      task("big", { type: "new_page", priority: 70 }),
      task("quick", { type: "image_alt", priority: 62, category: "onpage" }),
      ...["a", "b", "c", "d"].map((id) => task(id, { priority: 60 })),
      task("done", { status: "done", priority: 99 }),
    ];
    const picked = startHere(tasks, [], 5).map((t) => t.id);
    expect(picked[0]).toBe("quick");
    expect(picked).not.toContain("done");
    expect(picked.filter((id) => id.length === 1)).toHaveLength(3);
  });

  it("puts work under way first and lifts the pages that make money", () => {
    const picked = startHere(
      [
        task("plain", { priority: 60, url: "https://x.com/blog/" }),
        task("money", { priority: 55, url: "https://x.com/enquire/" }),
        task("due", { priority: 10, dueDate: "2026-12-30" }),
      ],
      ["https://www.x.com/enquire"],
    ).map((t) => t.id);
    expect(picked).toEqual(["due", "money", "plain"]);
  });

  it("sizes work by type", () => {
    expect(effortOf("image_alt")).toBe("quick");
    expect(effortOf("support_page")).toBe("big");
    expect(effortOf("refresh")).toBe("half-day");
  });
});
