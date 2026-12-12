import { describe, expect, it } from "vitest";
import { findGaps, summarizeGaps, tokens } from "./contentGaps";

const pages = [
  {
    url: "https://x.in/what-is-d2c/",
    title: "What is D2C?",
    head: "What is D2C? what is d2c",
    text: "Direct to consumer brands sell online. Shipping and returns matter.",
  },
  {
    url: "https://x.in/shipping/",
    title: "Shipping for sellers",
    head: "Shipping for sellers shipping",
    text: "How couriers work. Cash on delivery and returns handling.",
  },
];

const kw = (keyword: string, volume: number) => ({
  keyword,
  volume,
  difficulty: 10,
  cpc: null,
  intent: "informational",
});

describe("tokens", () => {
  it("drops filler words and plurals", () => {
    expect(tokens("Best sellers in the Cities")).toEqual([
      "best",
      "seller",
      "city",
    ]);
  });
});

describe("findGaps", () => {
  it("marks a keyword with a page as covered", () => {
    const [row] = findGaps([kw("what is d2c", 500)], pages);
    expect(row.status).toBe("covered");
    expect(row.page?.url).toBe("https://x.in/what-is-d2c/");
  });

  it("marks a keyword only mentioned in the body as weak", () => {
    const [row] = findGaps([kw("cash on delivery returns", 200)], pages);
    expect(row.status).toBe("weak");
    expect(row.advice).toContain("Only mentioned in passing");
  });

  it("marks a keyword nothing covers as a gap and points to the closest page", () => {
    const [row] = findGaps([kw("myntra seller login", 900)], pages);
    expect(row.status).toBe("gap");
    expect(row.page).toBeNull();
    const [near] = findGaps([kw("shipping aggregator", 90)], pages);
    expect(near.status).toBe("gap");
    expect(near.page?.title).toBe("Shipping for sellers");
  });

  it("lists gaps first, biggest search volume first, and totals them", () => {
    const rows = findGaps(
      [
        kw("what is d2c", 500),
        kw("blinkit seller", 100),
        kw("myntra seller login", 900),
      ],
      pages,
    );
    expect(rows.map((r) => r.keyword)).toEqual([
      "myntra seller login",
      "blinkit seller",
      "what is d2c",
    ]);
    expect(summarizeGaps(rows)).toMatchObject({
      gap: 2,
      covered: 1,
      gapVolume: 1000,
    });
  });
});
