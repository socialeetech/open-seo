import { describe, expect, it } from "vitest";
import {
  hasAiOverview,
  isValidWeekStart,
  summarizeAiPresence,
  weekStartOf,
} from "./aiNumbers";

describe("hasAiOverview", () => {
  it("finds the AI Overview feature and ignores bad data", () => {
    expect(hasAiOverview('["organic","ai_overview"]')).toBe(true);
    expect(hasAiOverview('["organic"]')).toBe(false);
    expect(hasAiOverview(null)).toBe(false);
    expect(hasAiOverview("not json")).toBe(false);
  });
});

describe("summarizeAiPresence", () => {
  it("counts a keyword once across devices", () => {
    const result = summarizeAiPresence([
      { keyword: "D2C agency", serpFeatures: '["ai_overview"]' },
      { keyword: "d2c agency", serpFeatures: '["organic"]' },
      { keyword: "seo", serpFeatures: null },
    ]);
    expect(result).toEqual({
      tracked: 2,
      withOverview: 1,
      keywords: ["d2c agency"],
    });
  });
});

describe("weekStartOf", () => {
  it("returns the Monday", () => {
    expect(weekStartOf(new Date("2026-12-17T10:00:00Z"))).toBe("2026-12-14");
    expect(weekStartOf(new Date("2026-12-14T00:00:00Z"))).toBe("2026-12-14");
    expect(weekStartOf(new Date("2026-12-20T23:00:00Z"))).toBe("2026-12-14");
  });
  it("validates Mondays only", () => {
    expect(isValidWeekStart("2026-12-14")).toBe(true);
    expect(isValidWeekStart("2026-12-15")).toBe(false);
    expect(isValidWeekStart("nope")).toBe(false);
  });
});
