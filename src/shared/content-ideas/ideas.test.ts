import { describe, expect, it } from "vitest";
import { buildIdeas } from "./ideas";

describe("buildIdeas", () => {
  it("ranks rising queries first and treats Breakout as the strongest", () => {
    const ideas = buildIdeas([
      {
        keyword: "d2c marketing",
        source: "trends",
        payload: {
          top: [{ query: "d2c brands", value: 100 }],
          rising: [
            { query: "d2c on whatsapp", value: "Breakout" },
            { query: "d2c ads cost", value: 250 },
          ],
        },
      },
    ]);
    expect(ideas.map((idea) => idea.idea)).toEqual([
      "d2c on whatsapp",
      "d2c ads cost",
      "d2c brands",
    ]);
    expect(ideas[0]?.kind).toBe("rising");
  });

  it("keeps the strongest form of an idea seen twice and drops the seed itself", () => {
    const ideas = buildIdeas([
      {
        keyword: "d2c marketing",
        source: "trends",
        payload: {
          top: [
            { query: "How to start d2c", value: 90 },
            { query: "d2c marketing", value: 100 },
          ],
          rising: [],
        },
      },
      {
        keyword: "d2c marketing",
        source: "paa",
        payload: {
          questions: ["how to start d2c"],
          relatedSearches: ["d2c marketing agency"],
        },
      },
    ]);
    const start = ideas.find(
      (idea) => idea.idea.toLowerCase() === "how to start d2c",
    );
    expect(start?.kind).toBe("question");
    expect(ideas.some((idea) => idea.idea === "d2c marketing")).toBe(false);
    expect(ideas).toHaveLength(2);
  });

  it("skips signals it cannot read", () => {
    expect(
      buildIdeas([{ keyword: "x", source: "paa", payload: { questions: 5 } }]),
    ).toEqual([]);
  });
});
