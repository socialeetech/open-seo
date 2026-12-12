import { describe, expect, it } from "vitest";
import { readEdit, untouchedUrls } from "./editImpact";

const windows = {
  pre: { startDate: "2026-11-01", endDate: "2026-11-14" },
  post: { startDate: "2026-11-15", endDate: "2026-11-28" },
  postDays: 14,
  complete: true,
};
const row = (
  page: string,
  clicks: number,
  impressions: number,
  position = 10,
) => ({
  keys: [page],
  clicks,
  impressions,
  position,
});

describe("untouchedUrls", () => {
  it("drops pages edited anywhere in the span, however the address is spelled", () => {
    const urls = untouchedUrls(
      ["https://a.in/x/", "https://a.in/y/", "https://a.in/z/"],
      [
        { changeDate: "2026-11-20", url: "https://www.a.in/x" },
        { changeDate: "2026-10-01", url: "https://a.in/y/" },
        { changeDate: "2026-11-05", url: null },
      ],
      { startDate: "2026-11-01", endDate: "2026-11-28" },
    );
    expect(urls).toEqual(["https://a.in/y/", "https://a.in/z/"]);
  });
});

describe("readEdit", () => {
  const edit = {
    url: "https://a.in/x/",
    editDate: "2026-11-15",
    summary: "Rewrote the intro",
  };

  it("sets the page's change against the untouched pages' change", () => {
    const result = readEdit({
      edit,
      windows,
      preRows: [
        row("https://a.in/x/", 100, 1000),
        row("https://a.in/z/", 100, 1000),
      ],
      postRows: [
        row("https://a.in/x/", 150, 1200),
        row("https://a.in/z/", 110, 1000),
      ],
      controlUrls: ["https://a.in/z/"],
      changes: [{ changeDate: "2026-11-15", url: "https://a.in/x/" }],
    });
    expect(result.clicksVsControl).toBeCloseTo(40);
    expect(result.impressionsVsControl).toBeCloseTo(20);
    expect(result.controlPages).toBe(1);
    expect(result.caveats).toEqual([]);
  });

  it("warns about thin traffic, a second edit and site-wide changes", () => {
    const result = readEdit({
      edit,
      windows,
      preRows: [row("https://a.in/x/", 2, 30)],
      postRows: [row("https://a.in/x/", 6, 40)],
      controlUrls: [],
      changes: [
        { changeDate: "2026-11-15", url: "https://a.in/x/" },
        { changeDate: "2026-11-20", url: "https://a.in/x/" },
        { changeDate: "2026-11-03", url: null },
      ],
    });
    expect(result.control).toBeNull();
    expect(result.clicksVsControl).toBeNull();
    expect(result.caveats).toEqual([
      "thin_traffic",
      "edited_again",
      "site_wide_change",
    ]);
  });
});
