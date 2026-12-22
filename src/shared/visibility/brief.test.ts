import { describe, expect, it } from "vitest";
import { bingActions, lowCtrActions, rankActions } from "./brief";

describe("visibility brief", () => {
  it("flags a page-one query that is clicked far less than normal", () => {
    const [action] = lowCtrActions([
      {
        query: "laptop sleeves",
        page: "https://x.com/a",
        clicks: 5,
        impressions: 639,
        ctr: 0.008,
        position: 3,
      },
    ]);
    expect(action.kind).toBe("low-ctr");
    expect(action.estClicks).toBeGreaterThan(30);
  });

  it("marks a Bing query Google never showed as a content gap", () => {
    const rows = [
      { label: "mouse pad cute", clicks: 0, impressions: 60, position: 14 },
      { label: "laptop sleeves", clicks: 0, impressions: 60, position: 14 },
    ];
    const actions = bingActions(rows, new Set(["laptop sleeves"]));
    expect(actions.map((a) => a.kind)).toEqual(["content-gap", "bing-weak"]);
  });

  it("puts the biggest upside first", () => {
    const base = {
      source: "google" as const,
      kind: "k",
      title: "t",
      why: "",
      evidence: "",
      next: "",
    };
    const ranked = rankActions(
      [
        { ...base, key: "a", priority: 40, estClicks: 5 },
        { ...base, key: "b", priority: 80, estClicks: 90 },
      ],
      1,
    );
    expect(ranked[0].key).toBe("b");
  });
});
