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
    const picked = startHere(tasks, 5).map((t) => t.id);
    expect(picked[0]).toBe("quick");
    expect(picked).not.toContain("done");
    expect(picked.filter((id) => id.length === 1)).toHaveLength(3);
  });

  it("sizes work by type", () => {
    expect(effortOf("image_alt")).toBe("quick");
    expect(effortOf("support_page")).toBe("big");
    expect(effortOf("refresh")).toBe("half-day");
  });
});
