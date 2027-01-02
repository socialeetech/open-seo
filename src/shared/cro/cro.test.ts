import { describe, expect, it } from "vitest";
import { pickAudience, type VisitRow } from "./audience";
import { brokenPromises, matchQuery } from "./match";
import { offerCauses } from "./insights";
import { compareOffers } from "./offer";
import { pageCauses, type PageFacts } from "./pageCauses";
import { readSections } from "./sections";
import { siteCauses } from "./siteCauses";
import type { Cell, PageRead, SiteFacts } from "./types";
import { judge, pickUnit } from "./unit";
import { judgePages } from "./verdict";

const cell = (
  page: string,
  source: string,
  sessions: number,
  conversions: number,
  over: Partial<Cell> = {},
): Cell => ({
  page,
  source,
  sessions,
  conversions,
  engaged: sessions,
  micro: 0,
  ...over,
});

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

const visits = (
  country: string,
  sessions: number,
  stayed: number,
  sourceMedium = "(direct) / (none)",
): VisitRow => ({
  country,
  sourceMedium,
  sessions,
  engaged: sessions * stayed,
});

const site = (over: Partial<SiteFacts> = {}): SiteFacts => ({
  siteType: "ecommerce",
  days: 28,
  audience: pickAudience([visits("India", 2000, 0.6)], "people"),
  unit: { kind: "goal", one: "order", many: "orders", worth: 1, tooFew: false },
  sourceFunnels: [],
  removedCheckouts: 0,
  mislabelledAds: [],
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
  choices: 0,
  deliveryUnclear: false,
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

const funnel = (source: string, engaged: number, steps: number[]) => ({
  source,
  sessions: 1000,
  engaged,
  steps,
  revenue: 0,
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

  it("doesn't compare an ad that only lands here with itself", () => {
    expect(
      verdict(cell("/a", "Ad", 500, 2), cell("/a", "Organic", 500, 25)),
    ).toMatchObject({ verdict: "match", source: { name: "Ad" } });
  });

  it("says nothing on a handful of visits", () => {
    expect(verdict(cell("/a", "Paid", 40, 0))?.verdict).toBe("too_little_data");
  });
});

describe("judging with few sales", () => {
  it("uses carts, and falls back to who stays", () => {
    const steps = [
      step("visit", 1500, 500),
      step("add_to_cart", 60, 40),
      step("purchase", 6, 4),
    ];
    const unit = pickUnit("ecommerce", steps);
    expect(unit).toMatchObject({ kind: "micro", worth: 0.1, tooFew: true });
    const rest = { micro: 90, engaged: 900 };
    const pages = judge(
      [
        cell("/rest", "Paid", 1500, 10, rest),
        cell("/carts", "Paid", 400, 0, { micro: 2, engaged: 240 }),
        cell("/leave", "Paid", 60, 0, { micro: 2, engaged: 6 }),
      ],
      unit,
      10,
    );
    const at = (path: string) => pages.find((p) => p.page === path);
    expect(at("/carts")).toMatchObject({ verdict: "page", by: "unit" });
    expect(at("/leave")).toMatchObject({ verdict: "page", by: "stayed" });
  });
});

describe("siteCauses", () => {
  it("says who was left out before anything else", () => {
    const audience = pickAudience(
      [visits("Singapore", 9000, 0.02), visits("India", 2000, 0.6)],
      "people",
    );
    const [first] = siteCauses(site({ audience }));
    expect(first).toMatchObject({ id: "measure:bots" });
    expect(first?.evidence).toEqual(["Singapore: 9,000 visits, 2% stayed"]);
  });

  it("finds the step where one source loses its people", () => {
    const causes = siteCauses(
      site({
        sourceFunnels: [
          funnel("Google search", 600, [500, 80, 50, 30]),
          funnel("Meta ads", 580, [480, 12, 8, 3]),
        ],
      }),
    );
    expect(causes.find((c) => c.id === "source:Meta ads")?.title).toContain(
      "add to the cart",
    );
  });

  it("reads doubts off the busiest pages only when they share them", () => {
    const read = (path: string, over: Partial<PageRead>) => ({
      page: path,
      read: page(over),
    });
    const causes = offerCauses("ecommerce", [
      read("/a", { signals: ["reviews", "delivery_time"] }),
      read("/b", { signals: ["reviews"], deliveryUnclear: true }),
    ]);
    const shared = causes.find((c) => c.id === "offer:site");
    expect(shared?.title).toContain("returns");
    expect(shared?.title).not.toContain("reviews");
    expect(causes.map((c) => c.id)).toContain("offer:delivery");
  });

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
    unit: {
      kind: "goal",
      one: "lead",
      many: "leads",
      worth: 1,
      tooFew: false,
    },
    steps: [],
    views: 0,
    onward: 0,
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
        by: "unit",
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
