import { describe, expect, it } from "vitest";
import { brokenPromises, matchQuery } from "./match";
import { compareOffers } from "./offer";
import { pageCauses, type PageFacts } from "./pageCauses";
import { readSections } from "./sections";
import { siteCauses } from "./siteCauses";
import type { Cell, PageRead, SiteFacts } from "./types";
import { judgePages } from "./verdict";

const cell = (
  page: string,
  source: string,
  sessions: number,
  conversions: number,
): Cell => ({ page, source, sessions, conversions, engaged: sessions });

/** The rest of the site: 5% from both sources. */
const REST = [
  cell("/rest", "Paid", 2000, 100),
  cell("/rest", "Organic", 2000, 100),
];

const step = (event: string, mobile: number, desktop: number) => ({
  event,
  label: event,
  mobile,
  desktop,
  total: mobile + desktop,
  previous: mobile + desktop,
});

const site = (over: Partial<SiteFacts> = {}): SiteFacts => ({
  siteType: "ecommerce",
  goals: ["purchase"],
  emptyGoals: [],
  steps: [
    step("visit", 1000, 1000),
    step("view_item", 600, 600),
    step("add_to_cart", 80, 80),
    step("begin_checkout", 50, 50),
    step("purchase", 30, 30),
  ],
  cells: [],
  browsers: [],
  adQueries: [],
  campaigns: [],
  products: [],
  searches: [],
  forms: [],
  behaviour: [],
  slowPages: [],
  ...over,
});
const ids = (facts: SiteFacts) => siteCauses(facts).map((c) => c.id);

const page = (over: Partial<PageRead> = {}): PageRead => ({
  url: "https://shop.test/sleeves",
  title: "Arm sleeves for running",
  heading: "Arm sleeves",
  kind: "product",
  price: 500,
  wasPrice: null,
  currency: "INR",
  inStock: true,
  rating: null,
  reviews: null,
  signals: [],
  pricesSeen: [],
  formFields: null,
  buttons: [],
  sections: [],
  opening: "Light arm sleeves for runners",
  words: 200,
  ...over,
});

const product = (name: string, carts: number, marketPrice: number | null) => ({
  name,
  id: name,
  views: 1000,
  carts,
  purchases: carts / 2,
  price: 500,
  marketPrice,
  currency: "INR",
});

const row = (event: string, item: string, sessions: number, value = 0) => ({
  event,
  item,
  sessions,
  value,
});

describe("judgePages", () => {
  const verdict = (...rows: Cell[]) =>
    judgePages([...rows, ...REST]).find((p) => p.page === "/a");

  it("blames the page when every source falls short", () => {
    expect(
      verdict(cell("/a", "Paid", 500, 4), cell("/a", "Organic", 500, 5)),
    ).toMatchObject({ verdict: "page", source: null });
  });

  it("blames the match when one source fails and the rest convert", () => {
    expect(
      verdict(cell("/a", "Paid", 500, 2), cell("/a", "Organic", 500, 25)),
    ).toMatchObject({ verdict: "match", source: { name: "Paid" } });
  });

  it("says nothing on a handful of visits", () => {
    expect(verdict(cell("/a", "Paid", 40, 0))?.verdict).toBe("too_little_data");
  });
});

describe("siteCauses", () => {
  it("finds nothing wrong with a healthy site", () => {
    expect(ids(site())).toEqual([]);
  });

  it("puts missing tracking first and guesses nothing from it", () => {
    const facts = site({
      goals: [],
      steps: [step("visit", 1000, 1000), step("goal", 0, 0)],
    });
    expect(ids(facts)).toEqual(["measure:none"]);
  });

  it("names the step where phones fall behind", () => {
    const facts = site({
      steps: [
        step("visit", 2000, 1000),
        step("view_item", 1200, 600),
        step("add_to_cart", 160, 80),
        step("begin_checkout", 100, 50),
        step("purchase", 8, 30),
      ],
    });
    const gap = siteCauses(facts).find((c) => c.id === "device:mobile");
    expect(gap?.detail).toContain('"purchase"');
    expect(gap?.lost).toBeGreaterThan(10);
  });

  it("separates fewer visitors from a worse site", () => {
    const before = site().steps;
    const halved = before.map((s) => ({ ...s, previous: s.total * 2 }));
    expect(ids(site({ steps: halved }))).toContain("trend:visits");
    const broke = before.map((s) =>
      s.event === "purchase" ? { ...s, previous: s.total * 2 } : s,
    );
    const trend = siteCauses(site({ steps: broke })).find(
      (c) => c.id === "trend:rate",
    );
    expect(trend?.title).toContain("purchase");
  });

  it("spots one broken browser", () => {
    const browsers = [
      { browser: "Chrome", device: "mobile", sessions: 2000, conversions: 60 },
      { browser: "Safari", device: "mobile", sessions: 800, conversions: 1 },
    ];
    expect(ids(site({ browsers }))).toContain("browser:mobile:Safari");
  });

  it("blames the price only where the market is cheaper", () => {
    const causes = siteCauses(
      site({
        products: [
          product("good", 200, 500),
          product("dear", 20, 350),
          product("dull", 20, 500),
        ],
      }),
    );
    const evidence = (id: string) =>
      causes.find((c) => c.id === id)?.evidence.join();
    expect(evidence("price:market")).toContain("dear");
    expect(evidence("price:market")).not.toContain("dull");
    expect(evidence("products:weak")).toContain("dull");
  });
});

describe("matchQuery", () => {
  const fit = (query: string, read = page()) =>
    matchQuery(query, read, `${read.title} ${read.opening} washable fabric`);

  it("wants the searched words up front", () => {
    expect(fit("arm sleeve").fit).toBe("good");
    expect(fit("washable fabric").fit).toBe("weak");
    expect(fit("leather gloves").reason).toContain("leather gloves");
  });

  it("knows a question, a purchase and a job search apart", () => {
    expect(fit("how to wear arm sleeves").fit).toBe("poor");
    expect(fit("buy arm sleeves", page({ kind: "article" })).fit).toBe("poor");
    expect(fit("arm sleeves jobs").reason).toContain("a job");
    expect(fit("arm sleeves price", page({ price: null })).reason).toContain(
      "price",
    );
  });
});

describe("brokenPromises", () => {
  it("lists what the ad says and the page doesn't", () => {
    const ad = "50% off arm sleeves at ₹1,499. Free delivery!";
    expect(brokenPromises(ad, page(), "Now ₹ 1499 only")).toEqual([
      "free delivery",
      "50%",
    ]);
  });
});

describe("compareOffers", () => {
  it("compares price in the same currency and counts what most rivals show", () => {
    const rival = (price: number, over: Partial<PageRead> = {}) =>
      page({ price, signals: ["returns"], ...over });
    expect(
      compareOffers(page({ signals: ["video"] }), [
        rival(380),
        rival(420),
        rival(5, { currency: "USD", signals: [] }),
      ]),
    ).toMatchObject({
      rivalPrice: 400,
      dearerBy: 0.25,
      missing: ["returns"],
      ahead: ["video"],
    });
  });
});

describe("readSections", () => {
  const rows = [
    row("cro_section", "01 Intro", 100),
    row("cro_section", "02 Specs", 80),
    row("cro_section", "03 Reviews", 30),
    row("cro_leave", "02 Specs", 45),
    row("cro_time", "02 Specs", 80, 800),
  ];

  it("finds where interest dies", () => {
    const report = readSections(rows);
    expect(report?.biggestFall).toMatchObject({ from: "Specs", to: "Reviews" });
    expect(report?.sections[1]).toMatchObject({ left: 0.45, seconds: 10 });
  });

  it("waits for enough visits", () => {
    expect(readSections([row("cro_section", "01 Intro", 20)])).toBeNull();
  });
});

describe("pageCauses", () => {
  const facts: PageFacts = {
    siteType: "leads",
    url: "/a",
    verdict: null,
    live: null,
    queries: [],
    adText: null,
    sections: null,
    offer: null,
    behaviour: [],
    lcpMs: null,
    form: null,
  };

  it("blames the searches, with the lost conversions, when the match is off", () => {
    const [first] = pageCauses({
      ...facts,
      live: { read: page(), text: "arm sleeves" },
      verdict: {
        page: "/a",
        verdict: "match",
        sessions: 500,
        conversions: 2,
        expected: 25,
        lost: 23,
        source: { name: "Paid Search", sessions: 400, conversions: 0 },
      },
      queries: [
        { name: "leather gloves", sessions: 300, conversions: 0, from: "ad" },
        { name: "arm sleeves", sessions: 100, conversions: 2, from: "ad" },
      ],
    });
    expect(first).toMatchObject({ id: "match:queries", lost: 23 });
    expect(first?.evidence).toHaveLength(1);
  });

  it("names the field people stop at", () => {
    const [first] = pageCauses({
      ...facts,
      form: { starts: 100, submits: 10 },
      sections: {
        sections: [],
        clicks: [],
        fields: [{ name: "Annual income", sessions: 60 }],
        biggestFall: null,
      },
    });
    expect(first?.detail).toContain("Annual income");
  });
});
