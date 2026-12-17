import { describe, expect, it } from "vitest";
import { sameKeyword, termMatches } from "./match";

describe("keyword matching", () => {
  it("matches containing terms in either direction", () => {
    expect(termMatches("d2c agency", "D2C Agency in India")).toBe(true);
    expect(termMatches("d2c marketing agency", "d2c agency")).toBe(false);
    expect(termMatches("seo", "  SEO ")).toBe(true);
    expect(termMatches("", "x")).toBe(false);
  });
  it("compares keywords ignoring case and spacing", () => {
    expect(sameKeyword("D2C  agency", "d2c agency")).toBe(true);
  });
});
