import { describe, expect, it } from "vitest";
import { findGaps, funnelOf, summarizeGaps, tokens } from "./contentGaps";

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
        kw("blinkit seller shipping", 100),
        kw("myntra seller shipping", 900),
      ],
      pages,
    );
    expect(rows.map((r) => r.keyword)).toEqual([
      "myntra seller shipping",
      "blinkit seller shipping",
      "what is d2c",
    ]);
    expect(summarizeGaps(rows)).toMatchObject({
      gap: 2,
      covered: 1,
      gapVolume: 1000,
    });
  });
});

const demand = (keyword: string) => ({
  keyword,
  volume: 100,
  difficulty: null,
  cpc: null,
  intent: null,
});

describe("relevance", () => {
  const sitePages = [1, 2, 3, 4].map((n) => ({
    url: `https://x.in/p${n}`,
    title: `Ecommerce marketing agency ${n} &#038; more`,
    head: "ecommerce marketing agency d2c performance",
    text: "",
  }));

  it("separates unrelated, learner and on-topic keywords", () => {
    const rows = findGaps(
      [
        demand("night lamp"),
        demand("power factor"),
        demand("marketing course"),
        demand("d2c marketing agency kerala"),
      ],
      sitePages,
    );
    const by = (k: string) => rows.find((r) => r.keyword === k)?.relevance;
    expect(by("night lamp")).toBe("unrelated");
    expect(by("power factor")).toBe("unrelated");
    expect(by("marketing course")).toBe("learner");
    expect(by("d2c marketing agency kerala")).toBe("on_topic");
  });

  it("decodes HTML entities in the closest page title", () => {
    const [row] = findGaps(
      [demand("ecommerce marketing agency pune")],
      sitePages,
    );
    expect(row?.page?.title).toContain("& more");
  });

  it("ignores question words when judging the topic", () => {
    const rows = findGaps(
      [
        demand("what is colonoscopy test"),
        demand("best ecommerce marketing agency"),
      ],
      sitePages,
    );
    expect(
      rows.find((r) => r.keyword === "what is colonoscopy test")?.relevance,
    ).toBe("unrelated");
    expect(
      rows.find((r) => r.keyword === "best ecommerce marketing agency")
        ?.relevance,
    ).toBe("on_topic");
  });
});

describe("funnel", () => {
  it("puts hiring searches at the bottom, comparisons in the middle, learning at the top", () => {
    expect(funnelOf("d2c marketing agency in surat", null)).toBe("bottom");
    expect(funnelOf("performance marketing cost", null)).toBe("bottom");
    expect(funnelOf("best shopify apps vs klaviyo", null)).toBe("middle");
    expect(funnelOf("how to choose a marketing agency", null)).toBe("bottom");
    expect(funnelOf("roas calculator", null)).toBe("middle");
    expect(funnelOf("what is d2c", null)).toBe("top");
    expect(funnelOf("what is an agency", null)).toBe("top");
    expect(funnelOf("d2c brands", "transactional")).toBe("bottom");
  });

  it("orders open gaps bottom first", () => {
    const rows = findGaps(
      [
        {
          keyword: "what is d2c",
          volume: 9000,
          difficulty: null,
          cpc: null,
          intent: null,
        },
        {
          keyword: "roas calculator",
          volume: 500,
          difficulty: null,
          cpc: null,
          intent: null,
        },
        {
          keyword: "d2c agency",
          volume: 100,
          difficulty: null,
          cpc: null,
          intent: null,
        },
      ],
      [],
    );
    expect(rows.map((r) => r.funnel)).toEqual(["bottom", "middle", "top"]);
  });
});
