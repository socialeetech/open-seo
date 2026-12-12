import { describe, expect, it } from "vitest";
import { extractPageDetails, parseStoredDetails } from "./pageDetails";

const PAGE = "https://ecommerce.socialee.in/p/";

describe("extractPageDetails", () => {
  it("reads the Yoast tags and the shape of the body", () => {
    const html = [
      "<h2>Sell on <em>Myntra</em></h2><h3>Fees &amp; margins</h3><h4>skip</h4>",
      '<img src="a" alt="logo"><img src="b" alt=""><img src="c">',
      '<a href="/insights/x/">a</a><a href="https://www.ecommerce.socialee.in/y/">b</a>',
      '<a href="https://seller.myntra.com/">c</a><a href="#top">d</a><a href="mailto:a@b.in">e</a>',
    ].join("");
    const details = extractPageDetails({
      html,
      pageUrl: PAGE,
      publishedAt: "2026-01-02T00:00:00",
      yoast: {
        canonical: PAGE,
        robots: { index: "index", follow: "follow", "max-snippet": "-1" },
        og_image: [{ url: "https://x/y.png" }],
        schema: {
          "@graph": [
            { "@type": "WebPage" },
            { "@type": ["Article", "WebPage"] },
          ],
        },
      },
    });
    expect(details).toMatchObject({
      canonical: PAGE,
      robots: "index, follow",
      ogImage: "https://x/y.png",
      schemaTypes: ["WebPage", "Article"],
      headings: [
        { level: 2, text: "Sell on Myntra" },
        { level: 3, text: "Fees & margins" },
      ],
      imageCount: 3,
      imagesMissingAlt: 2,
      internalLinks: 2,
      externalLinks: 1,
    });
  });

  it("round-trips through storage and drops values that no longer parse", () => {
    const details = extractPageDetails({
      html: "",
      pageUrl: PAGE,
      publishedAt: null,
      yoast: undefined,
    });
    expect(parseStoredDetails(JSON.stringify(details))).toEqual(details);
    expect(parseStoredDetails(null)).toBeNull();
    expect(parseStoredDetails('{"canonical":1}')).toBeNull();
  });
});
