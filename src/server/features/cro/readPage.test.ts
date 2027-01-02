import { describe, expect, it, vi } from "vitest";
import { clarityRows } from "./ClarityService";
import { readHtml } from "./readPage";

vi.mock("cloudflare:workers", () => ({ env: {}, waitUntil: vi.fn() }));
vi.mock("@/server/features/cro/CroRepository", () => ({ CroRepository: {} }));

const URL_ = "https://shop.test/p/sleeves";

describe("readHtml", () => {
  it("reads what a product page offers", () => {
    const { read } = readHtml(
      `<html><head><title>Arm sleeves</title>
      <script type="application/ld+json">{"@type":"Product","offers":[
        {"@type":"Offer","price":"1,499.00","priceCurrency":"INR","availability":"https://schema.org/OutOfStock"},
        {"@type":"Offer","price":"1499","priceCurrency":"INR","availability":"https://schema.org/InStock"}],
        "aggregateRating":{"@type":"AggregateRating","ratingValue":4.6,"reviewCount":"212"}}</script></head>
      <body><main><h1>Arm sleeves</h1><del>₹1,999</del> ₹1,499
      <button>Add to cart</button><button>Size guide</button>
      <p>Free delivery. Delivered in 3-5 days. 7 day returns. Cash on delivery.</p>
      <h2>Reviews</h2><a href="tel:+911234">Call</a></main></body></html>`,
      URL_,
    );
    expect(read).toMatchObject({
      kind: "product",
      price: 1499,
      wasPrice: 1999,
      currency: "INR",
      // One size is left.
      inStock: true,
      reviews: 212,
      buttons: ["Add to cart", "Call"],
      sections: ["Reviews"],
    });
    expect(read.signals).toEqual([
      "free_delivery",
      "delivery_time",
      "returns",
      "cash_on_delivery",
      "phone",
      "reviews",
    ]);
  });

  it("counts the fields of an enquiry form, not of search or login", () => {
    const { read } = readHtml(
      `<body><main><h1>Admissions</h1>
      <form role="search"><input name="q"></form>
      <form><input type="password"><input name="user"></form>
      <form><input type="hidden" name="t"><input name="name"><input name="phone">
      <select name="centre"></select><textarea name="note"></textarea>
      <input type="submit" value="Send"></form>
      <p>Fees from ₹ 2,500 a month</p></main></body>`,
      URL_,
    );
    expect(read).toMatchObject({
      formFields: 4,
      price: null,
      pricesSeen: ["₹ 2,500"],
    });
  });
});

const row = (Url: string, rest: object) => ({
  Url,
  Device: "Mobile",
  ...rest,
});

describe("a theme's own notes and code", () => {
  it("reads only what shoppers see", () => {
    const { read } = readHtml(
      `<body><main><h1>Arm sleeves</h1>
      <!-- COD: set metafield > "Offer codes" > easy returns -->
      <div x-style="open>0?100:-100">Light and washable</div>
      <p>Free shipping on every order</p><p>Shipping calculated at checkout.</p>
      <variant-selects><fieldset>S M L</fieldset><fieldset>Black</fieldset></variant-selects>
      <div class="w" data-average-rating="5.00" data-number-of-reviews="2"></div>
      <form action="/cart/add"><input type="number" name="quantity"></form>
      <button><svg><path d="M0"/></svg><span>Add to Cart</span><span>Add to Cart</span></button>
      </main></body>`,
      "https://shop.test/products/sleeves",
    );
    expect(read).toMatchObject({
      reviews: 2,
      choices: 2,
      deliveryUnclear: true,
      formFields: null,
      buttons: ["Add to Cart"],
    });
    expect(read.signals).toEqual(["free_delivery", "reviews"]);
    expect(read.opening).not.toContain("100");
  });
});

describe("clarityRows", () => {
  it("adds up one page's addresses, weighted by visits", () => {
    const a = "https://www.shop.test/a?utm=1";
    const b = "https://shop.test/a/";
    expect(
      clarityRows([
        {
          metricName: "Traffic",
          information: [
            row(a, { totalSessionCount: "30" }),
            row(b, { totalSessionCount: 10 }),
          ],
        },
        {
          metricName: "DeadClickCount",
          information: [row(a, { sessionsWithMetricPercentage: 10 })],
        },
        {
          metricName: "ScrollDepth",
          information: [
            row(a, { averageScrollDepth: 40 }),
            row(b, { averageScrollDepth: 80 }),
          ],
        },
      ]),
    ).toEqual([
      expect.objectContaining({
        page: "shop.test/a",
        device: "Mobile",
        sessions: 40,
        dead: 3,
        scrollDepth: 0.5,
      }),
    ]);
  });
});
