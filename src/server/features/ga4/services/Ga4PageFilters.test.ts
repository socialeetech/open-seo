import { describe, expect, it } from "vitest";
import { isoFromGaDate, pageFilter, pagesFilter } from "./Ga4PageFilters";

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

describe("pagesFilter", () => {
  it("accepts every spelling of every page on both hosts", () => {
    const filter = pagesFilter("landingPage", [
      "https://www.example.com/a/",
      "https://example.com/b",
    ]);
    const text = JSON.stringify(filter);
    for (const path of ["/a", "/a/", "/b", "/b/"]) {
      expect(text).toContain(`"${path}"`);
    }
    expect(text).toContain('"www.example.com"');
    expect(text).toContain('"example.com"');
  });
});
