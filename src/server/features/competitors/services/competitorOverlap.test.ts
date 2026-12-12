import { describe, expect, it } from "vitest";
import { summarizeOverlap, type SerpRow } from "./competitorOverlap";

const row = (
  keyword: string,
  rank: number,
  domain: string,
  device: "desktop" | "mobile" = "desktop",
): SerpRow => ({
  trackingKeywordId: keyword,
  device,
  rank,
  domain,
  url: `https://${domain}/${keyword}`,
});

const text = new Map([
  ["a", "sell on meesho"],
  ["b", "sell on myntra"],
  ["c", "dtdc rates"],
]);

describe("summarizeOverlap", () => {
  const rows = [
    row("a", 1, "www.unicommerce.com"),
    row("b", 2, "unicommerce.com"),
    row("c", 9, "unicommerce.com"),
    row("a", 3, "ecommerce.socialee.in"),
    row("a", 5, "youtube.com"),
    row("b", 7, "youtube.com"),
    row("a", 2, "sellerseva.com"),
    // Same domain and keyword on the other device counts once, at its best rank.
    row("a", 4, "sellerseva.com", "mobile"),
  ];

  it("ranks rivals by how many tracked keywords they share, leaving out the site itself", () => {
    const result = summarizeOverlap({
      rows,
      keywordText: text,
      ownDomains: ["ecommerce.socialee.in"],
      limit: 10,
    });
    expect(result.keywordsWithResults).toBe(3);
    expect(result.rows.map((r) => r.domain)).toEqual([
      "unicommerce.com",
      "youtube.com",
      "sellerseva.com",
    ]);
    const first = result.rows[0];
    expect(first.keywords).toBe(3);
    expect(first.share).toBe(1);
    expect(first.bestRank).toBe(1);
    expect(first.avgRank).toBe(4);
    expect(first.samples[0]).toEqual({ keyword: "sell on meesho", rank: 1 });
  });

  it("flags platforms and keeps the best rank across devices", () => {
    const result = summarizeOverlap({
      rows,
      keywordText: text,
      ownDomains: ["socialee.in"],
      limit: 10,
    });
    expect(result.rows.find((r) => r.domain === "youtube.com")?.platform).toBe(
      true,
    );
    expect(
      result.rows.find((r) => r.domain === "unicommerce.com")?.platform,
    ).toBe(false);
    const seva = result.rows.find((r) => r.domain === "sellerseva.com");
    expect(seva?.keywords).toBe(1);
    expect(seva?.bestRank).toBe(2);
    // ecommerce.socialee.in is a subdomain of the site, so it's left out.
    expect(result.rows.some((r) => r.domain.includes("socialee"))).toBe(false);
  });

  it("returns nothing when no top 10 is saved", () => {
    const result = summarizeOverlap({
      rows: [],
      keywordText: text,
      ownDomains: ["socialee.in"],
      limit: 10,
    });
    expect(result).toEqual({ keywordsWithResults: 0, rows: [] });
  });
});
