import { describe, expect, it } from "vitest";
import { findConflicts } from "./cannibalisation";
import { expectedCtr } from "./ctr";
import { findDecay } from "./decay";
import { findOpportunities } from "./opportunities";
import { buildPlan } from "./plan";
import type { Demand, Opportunity, PlanSettings, Row } from "./types";

const none: PlanSettings = { priorityTerms: [], ignoreTerms: [] };
const row = (
  query: string,
  page: string,
  clicks: number,
  impressions: number,
  position: number,
): Row => ({ query, page, clicks, impressions, position });
const A = "https://x.com/a";
function pick(list: Opportunity[]): Opportunity {
  const hit = list.find((f) => f.query === "ivf cost");
  if (!hit) throw new Error("expected ivf cost");
  return hit;
}
const B = "https://x.com/b";

describe("expectedCtr", () => {
  it("falls as the spot gets worse", () => {
    expect(expectedCtr(1)).toBeGreaterThan(expectedCtr(5));
    expect(expectedCtr(5)).toBeGreaterThan(expectedCtr(15));
    expect(expectedCtr(15)).toBeGreaterThan(expectedCtr(40));
    expect(expectedCtr(40)).toBeGreaterThan(0);
  });
});

describe("findOpportunities", () => {
  const current = [
    row("ivf cost", A, 2, 400, 14),
    row("ivf success rate", A, 1, 150, 28),
    row("best clinic", B, 3, 300, 3),
    row("acme clinic", B, 50, 500, 1),
    row("tiny", B, 0, 3, 12),
  ];
  const demand: Demand[] = [
    { keyword: "ivf cost", volume: 4000, difficulty: 40, intent: "commercial" },
    {
      keyword: "ivf risks",
      volume: 1800,
      difficulty: null,
      intent: "informational",
    },
    { keyword: "ivf success rate", volume: 20, difficulty: null, intent: null },
  ];

  it("finds pushes, snippet fixes and missing pages, best first", () => {
    const found = findOpportunities({
      current,
      previous: [],
      demand,
      settings: { priorityTerms: [], ignoreTerms: ["acme"] },
    });
    const kinds = new Set(found.map((f) => f.kind));
    expect(kinds).toEqual(new Set(["push", "ctr", "create"]));
    expect(found.some((f) => f.query === "acme clinic")).toBe(false);
    expect(found.some((f) => f.query === "tiny")).toBe(false);
    for (let i = 1; i < found.length; i++)
      expect(found[i - 1].priority).toBeGreaterThanOrEqual(found[i].priority);
    expect(found.find((f) => f.query === "ivf risks")?.kind).toBe("create");
  });

  it("does not call a keyword missing when there is no search data", () => {
    const found = findOpportunities({
      current: [],
      previous: [],
      demand,
      settings: none,
    });
    expect(found).toEqual([]);
  });

  it("lets priority terms lift the score", () => {
    const plain = findOpportunities({
      current,
      previous: [],
      demand: [],
      settings: none,
    });
    const lifted = findOpportunities({
      current,
      previous: [],
      demand: [],
      settings: { priorityTerms: ["ivf"], ignoreTerms: [] },
    });
    expect(pick(lifted).parts.fit).toBeGreaterThan(pick(plain).parts.fit);
  });
});

describe("findConflicts", () => {
  it("flags two pages sharing the same searches", () => {
    const rows = [
      row("angioplasty cost", A, 20, 300, 6),
      row("angioplasty cost", B, 2, 200, 9),
      row("angioplasty price", A, 10, 150, 7),
      row("angioplasty price", B, 1, 100, 10),
      row("lonely query", A, 5, 200, 4),
    ];
    const found = findConflicts({ current: rows, settings: none });
    expect(found).toHaveLength(1);
    expect(found[0].queryCount).toBe(2);
    expect(new Set(found[0].pages.map((p) => p.page))).toEqual(new Set([A, B]));
    expect(found[0].advice).toContain("/a");
  });

  it("ignores a page that only has a sliver of the views", () => {
    const rows = [row("q", A, 20, 300, 5), row("q", B, 0, 10, 30)];
    expect(findConflicts({ current: rows, settings: none })).toEqual([]);
  });

  it("ignores archive pages", () => {
    const rows = [
      row("q", A, 20, 300, 5),
      row("q", "https://x.com/blog/page/2", 5, 200, 6),
    ];
    expect(findConflicts({ current: rows, settings: none })).toEqual([]);
  });
});

describe("findDecay", () => {
  it("lists pages that lost clicks and says why", () => {
    const previous = [
      row("q1", A, 40, 600, 4),
      row("q2", A, 20, 400, 5),
      row("steady", B, 30, 500, 6),
    ];
    const current = [
      row("q1", A, 10, 560, 9),
      row("q2", A, 5, 380, 10),
      row("steady", B, 29, 490, 6),
    ];
    const found = findDecay({ current, previous });
    expect(found).toHaveLength(1);
    expect(found[0].page).toBe(A);
    expect(found[0].cause).toBe("rank");
    expect(found[0].changePct).toBeLessThan(-30);
    expect(found[0].lostQueries[0].query).toBe("q1");
  });

  it("skips pages with too little traffic to judge", () => {
    const found = findDecay({
      previous: [row("q", A, 3, 40, 5)],
      current: [row("q", A, 0, 10, 8)],
    });
    expect(found).toEqual([]);
  });
});

describe("buildPlan", () => {
  it("groups work and respects the per-group limits", () => {
    const opportunities = findOpportunities({
      current: Array.from({ length: 20 }, (_, i) =>
        row(`kw ${i}`, `https://x.com/p${i}`, 1, 100 + i, 12),
      ),
      previous: [],
      demand: [],
      settings: none,
    });
    const plan = buildPlan({ opportunities, conflicts: [], decay: [] });
    expect(plan.filter((t) => t.group === "optimise")).toHaveLength(8);
    expect(plan.filter((t) => t.group === "links")).toHaveLength(5);
  });
});
