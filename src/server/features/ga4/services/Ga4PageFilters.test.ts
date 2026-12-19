import { describe, expect, it } from "vitest";
import { isoFromGaDate, pageFilter } from "./Ga4PageFilters";

describe("pageFilter", () => {
  it("accepts the page with and without its trailing slash, and the site with and without www", () => {
    const filter = pageFilter("pagePath", "https://www.x.com/a/b/");
    expect(JSON.stringify(filter)).toContain('"/a/b/"');
    expect(JSON.stringify(filter)).toContain('"/a/b"');
    expect(JSON.stringify(filter)).toContain('"x.com"');
    expect(JSON.stringify(filter)).toContain('"www.x.com"');
  });
});

describe("isoFromGaDate", () => {
  it("reads Analytics dates", () => {
    expect(isoFromGaDate("20261201")).toBe("2026-12-01");
    expect(isoFromGaDate("junk")).toBeNull();
  });
});
