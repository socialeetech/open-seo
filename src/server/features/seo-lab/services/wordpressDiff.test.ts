import { describe, expect, it } from "vitest";
import {
  changeDayFromModified,
  countWords,
  describePageChange,
  isFreshlyPublished,
  htmlToText,
  normalizeSiteUrl,
} from "./wordpressDiff";

const base = {
  title: "Almonds",
  wordCount: 100,
  contentHash: "a",
  metaTitle: "Buy almonds",
  metaDescription: "Fresh almonds",
};

describe("describePageChange", () => {
  it("names a brand new page", () => {
    expect(describePageChange(null, base)).toBe("New page: Almonds");
  });

  it("doesn't call an old page new just because we hadn't seen it", () => {
    expect(describePageChange(null, base, false)).toBe(
      "Edited (first time seen): Almonds",
    );
  });

  it("names each part that moved", () => {
    const next = {
      ...base,
      title: "California Almonds",
      contentHash: "b",
      wordCount: 160,
      metaDescription: "Fresh California almonds",
    };
    expect(describePageChange(base, next)).toBe(
      "title changed, meta description changed, body +60 words: California Almonds",
    );
  });

  it("calls small text edits small", () => {
    expect(
      describePageChange(base, { ...base, contentHash: "b", wordCount: 103 }),
    ).toBe("body text edited: Almonds");
  });

  it("says so when nothing we read changed", () => {
    expect(describePageChange(base, base)).toContain("no change to title");
  });
});

describe("html helpers", () => {
  it("strips tags, scripts and entities", () => {
    const text = htmlToText(
      "<p>Fresh &amp; crunchy</p><script>x()</script><b>nuts</b>",
    );
    expect(text).toBe("Fresh & crunchy nuts");
    expect(countWords(text)).toBe(4);
  });

  it("takes the day from the site's own stamp", () => {
    expect(changeDayFromModified("2026-12-12T09:15:00")).toBe("2026-12-12");
  });
});

describe("normalizeSiteUrl", () => {
  it("keeps only the https origin", () => {
    expect(normalizeSiteUrl("https://ecommerce.socialee.in/shop?x=1")).toBe(
      "https://ecommerce.socialee.in",
    );
    expect(normalizeSiteUrl("ecommerce.socialee.in")).toBe(
      "https://ecommerce.socialee.in",
    );
  });

  it("refuses non-public addresses", () => {
    expect(normalizeSiteUrl("http://example.com")).toBeNull();
    expect(normalizeSiteUrl("https://localhost")).toBeNull();
    expect(normalizeSiteUrl("https://127.0.0.1")).toBeNull();
    expect(normalizeSiteUrl("https://printer.local")).toBeNull();
  });
});

describe("isFreshlyPublished", () => {
  it("compares first save with latest edit", () => {
    expect(
      isFreshlyPublished("2026-12-12T09:00:00", "2026-12-12T09:02:00"),
    ).toBe(true);
    expect(
      isFreshlyPublished("2026-11-01T09:00:00", "2026-12-12T09:02:00"),
    ).toBe(false);
  });
});
