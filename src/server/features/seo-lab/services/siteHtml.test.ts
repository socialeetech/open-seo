import { describe, expect, it } from "vitest";
import { pageFromHtml } from "@/server/features/seo-lab/services/siteHtml";
import {
  extractPageDetails,
  yoastHeadSchema,
} from "@/server/features/seo-lab/services/pageDetails";

const SHOPIFY_PRODUCT = `<!doctype html><html><head>
<title>Blue Swag Laptop Sleeve &amp; Cover</title>
<meta name="description" content="A cool laptop sleeve">
<meta name="robots" content="noindex, follow">
<link rel="canonical" href="https://shop.test/products/blue-swag">
<meta property="og:image" content="https://cdn.test/a.jpg">
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Product"},{"@type":["Offer","Thing"]}]}</script>
</head><body><header><a href="/cart">Cart</a></header>
<main><h1>Blue Swag</h1><p>Light and easy to carry.</p><img src="a.jpg" alt=""><a href="/collections/sleeves">Sleeves</a></main>
<footer>Footer words</footer></body></html>`;

describe("pageFromHtml", () => {
  it("reads a store page the way WordPress's API would describe it", () => {
    const item = pageFromHtml({
      html: SHOPIFY_PRODUCT,
      url: "https://shop.test/products/blue-swag",
      lastmod: "2026-12-01T10:00:00Z",
    });
    expect(item.title?.rendered).toBe("Blue Swag");
    expect(item.content?.rendered).not.toContain("Footer words");
    expect(item.yoast_head_json?.title).toBe("Blue Swag Laptop Sleeve & Cover");
    expect(item.yoast_head_json?.description).toBe("A cool laptop sleeve");

    const details = extractPageDetails({
      html: item.content?.rendered ?? "",
      pageUrl: item.link,
      publishedAt: item.date,
      yoast: yoastHeadSchema.parse(item.yoast_head_json),
    });
    expect(details.robots).toBe("noindex, follow");
    expect(details.schemaTypes).toEqual(["Product", "Offer", "Thing"]);
    expect(details.imagesMissingAlt).toBe(1);
    expect(details.internalLinks).toBe(1);
  });
});
