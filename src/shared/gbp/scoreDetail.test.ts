import { describe, expect, it } from "vitest";
import { parseScoreDetail } from "./scoreDetail";

const detail = {
  title: "Rangoli Preschool",
  mapsUrl: null,
  keywordSource: "google",
  scorecard: {
    score: 18,
    label: "Weak",
    checks: [
      {
        id: "category",
        label: "Categories",
        weight: 14,
        points: 0.15,
        summary: "Primary: Pre-school.",
        actions: [{ title: "Fix", steps: ["Do it"], basis: "google" }],
      },
    ],
    actions: [],
    skipped: ["Keywords tracked"],
  },
  warnings: [],
};

describe("parseScoreDetail", () => {
  it("reads a saved scorecard back", () => {
    expect(parseScoreDetail(JSON.stringify(detail))?.scorecard.score).toBe(18);
  });
  it("returns null for nothing, junk or a changed shape", () => {
    expect(parseScoreDetail(null)).toBeNull();
    expect(parseScoreDetail("not json")).toBeNull();
    expect(parseScoreDetail(JSON.stringify({ title: "x" }))).toBeNull();
  });
});
