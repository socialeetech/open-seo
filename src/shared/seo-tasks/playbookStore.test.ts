import { describe, expect, it } from "vitest";
import { buildContext, generateTasks } from "./index";
import type { SitePage } from "./types";

const page = (url: string, over: Partial<SitePage> = {}): SitePage => ({
  url,
  title: url,
  type: "product",
  words: 300,
  metaTitle: "A good title for this page about things",
  metaDescription:
    "A description long enough to be useful, which says what the page offers and why a searcher should click on it today.",
  h1: 1,
  h2: 2,
  headings: [],
  robots: null,
  canonical: null,
  schemaTypes: [],
  imageCount: 1,
  imagesMissingAlt: 0,
  questionHeadings: 0,
  text: "",
  inbound: 3,
  outbound: 3,
  role: "standalone",
  ...over,
});

function keysFor(pages: SitePage[]) {
  const ctx = buildContext({
    rows: [],
    opportunities: [],
    conflicts: [],
    decay: [],
    demand: [],
    settings: { priorityTerms: [], ignoreTerms: [] },
    site: {
      siteUrl: "https://shop.example/",
      capped: false,
      pages,
      edges: [],
      site: {
        robotsFound: true,
        crawlers: [],
        sitemaps: [],
        sitemapReachable: true,
        indexnow: "found",
      },
    },
    audit: null,
    hasGsc: false,
  });
  return generateTasks(ctx).drafts.map((d) => d.key);
}

describe("store tasks", () => {
  it("groups product pages without Product markup into one task", () => {
    const pages = ["a", "b", "c", "d"].map((s) =>
      page(`https://shop.example/products/${s}`),
    );
    const keys = keysFor(pages);
    expect(keys.filter((k) => k.startsWith("technical:store"))).toEqual([
      "technical:store:product-schema",
    ]);
  });

  it("leaves a store with marked-up, full, linked products alone", () => {
    const pages = ["a", "b", "c"].map((s) =>
      page(`https://shop.example/products/${s}`, { schemaTypes: ["Product"] }),
    );
    expect(keysFor(pages).filter((k) => k.includes(":store:"))).toEqual([]);
  });
});
