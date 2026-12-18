import { describe, expect, it } from "vitest";
import type { Opportunity } from "@/shared/seo-plan/types";
import { buildContext, generateTasks } from "./index";
import {
  clusterQueries,
  existingPageFor,
  fitsBusiness,
  kindOf,
} from "./quality";
import type { SiteInputs, SitePage } from "./types";

const settings = { priorityTerms: [], ignoreTerms: [] };
const page = (url: string, over: Partial<SitePage> = {}): SitePage => ({
  url,
  title: url,
  type: "pages",
  words: 900,
  metaTitle: "A good title for this page about things",
  metaDescription:
    "A description long enough to be useful, which says what the page offers and why a searcher should click on it today.",
  h1: 1,
  h2: 3,
  headings: [],
  robots: null,
  canonical: null,
  schemaTypes: [],
  imageCount: 0,
  imagesMissingAlt: 0,
  questionHeadings: 0,
  text: "",
  inbound: 3,
  outbound: 3,
  role: "standalone",
  ...over,
});
const opp = (query: string, impressions: number): Opportunity => ({
  id: query,
  kind: "create",
  query,
  page: null,
  position: 30,
  impressions,
  clicks: 0,
  ctr: null,
  volume: impressions,
  difficulty: null,
  priority: 70,
  parts: { fit: 1, room: 1, traffic: 1, feasibility: 1, trend: 1 },
  estClicks: 10,
  why: "why",
  action: "act",
});

const SITE: SitePage[] = [
  page("https://x.com/d2c-marketing-agency/", {
    title: "D2C marketing agency",
    headings: [
      "D2C marketing agency in India",
      "Performance marketing for D2C",
    ],
    text: "d2c marketing agency india performance marketing brands growth ecommerce",
    role: "hub",
  }),
  page("https://x.com/performance-marketing/", {
    title: "Performance marketing",
    headings: ["Performance marketing for ecommerce brands"],
    text: "performance marketing ads roas ecommerce brands india",
  }),
  page("https://x.com/glossary/roas/", { title: "What is ROAS" }),
  page("https://x.com/roas-calculator/", { title: "ROAS calculator" }),
  page("https://x.com/case-studies/slyce/", { title: "Slyce case study" }),
];

function run(opps: Opportunity[]) {
  return generateTasks(
    buildContext({
      rows: [],
      opportunities: opps,
      conflicts: [],
      decay: [],
      demand: [],
      settings,
      site: {
        siteUrl: "https://x.com/",
        capped: false,
        pages: SITE,
        edges: [],
        site: {
          robotsFound: true,
          crawlers: [],
          sitemaps: [],
          sitemapReachable: true,
          indexnow: "found",
        },
      } satisfies SiteInputs,
      audit: null,
      hasGsc: true,
    }),
  ).drafts;
}

describe("task quality", () => {
  it("drops searches that have nothing to do with the business", () => {
    const drafts = run([
      opp("night lamp", 900),
      opp("amazon fire stick", 700),
      opp("d2c marketing agency pricing", 300),
    ]);
    const titles = drafts
      .filter((d) => d.type === "new_page")
      .map((d) => d.title);
    expect(titles).toEqual(['Write a page for "d2c marketing agency pricing"']);
  });

  it("drops learner searches and places the site never mentions", () => {
    const drafts = run([
      opp("performance marketing course", 800),
      opp("performance marketing agency in dubai", 500),
    ]);
    expect(drafts.some((d) => d.type === "new_page")).toBe(false);
  });

  it("joins close variants into one page task", () => {
    const clusters = clusterQueries([
      { query: "night lamp", size: 900 },
      { query: "night lamp bed", size: 400 },
      { query: "night lamp for bedroom", size: 300 },
      { query: "door bell", size: 200 },
    ]);
    expect(clusters.map((c) => c.lead.query)).toEqual([
      "night lamp",
      "door bell",
    ]);
    expect(clusters[0]?.variants).toHaveLength(2);
  });

  it("keeps each place as its own page", () => {
    const clusters = clusterQueries([
      { query: "marketing agency", size: 900 },
      { query: "marketing agency in pune", size: 400 },
    ]);
    expect(clusters).toHaveLength(2);
  });

  it("tells a service page from a tool, a glossary entry and an article", () => {
    expect(kindOf(SITE[0])).toBe("service");
    expect(kindOf(SITE[2])).toBe("glossary");
    expect(kindOf(SITE[3])).toBe("tool");
    expect(kindOf(SITE[4])).toBe("case");
    expect(kindOf(page("https://x.com/insights/what-is-d2c/"))).toBe("article");
  });

  it("asks for case-study links only on service pages, not glossary or calculators", () => {
    const drafts = run([]);
    const linked = drafts
      .filter((d) => d.type === "case_link")
      .map((d) => d.url);
    expect(linked).not.toContain("https://x.com/glossary/roas/");
    expect(linked).not.toContain("https://x.com/roas-calculator/");
    expect(linked).toContain("https://x.com/d2c-marketing-agency/");
  });

  it("suggests the schema that fits each kind of page", () => {
    const drafts = run([]);
    const byUrl = new Map(
      drafts
        .filter((d) => d.type === "page_schema")
        .map((d) => [d.url, d.title]),
    );
    expect(byUrl.get("https://x.com/roas-calculator/")).toContain(
      "WebApplication",
    );
    expect(byUrl.get("https://x.com/glossary/roas/")).toContain("DefinedTerm");
    expect(byUrl.get("https://x.com/d2c-marketing-agency/")).toContain(
      "Service",
    );
  });

  it("needs the search to match what the service pages sell, not one shared word", () => {
    const ctx = buildContext({
      rows: [],
      opportunities: [],
      conflicts: [],
      decay: [],
      demand: [],
      settings,
      site: {
        siteUrl: "https://x.com/",
        capped: false,
        pages: SITE,
        edges: [],
        site: {
          robotsFound: true,
          crawlers: [],
          sitemaps: [],
          sitemapReachable: true,
          indexnow: "found",
        },
      } satisfies SiteInputs,
      audit: null,
      hasGsc: true,
    });
    expect(fitsBusiness(ctx, "d2c marketing agency pricing")).toBe(true);
    expect(fitsBusiness(ctx, "performance marketing for ecommerce")).toBe(true);
    expect(fitsBusiness(ctx, "azure pricing calculator")).toBe(false);
    expect(fitsBusiness(ctx, "ppf calculator")).toBe(false);
    expect(fitsBusiness(ctx, "amazon customer care number")).toBe(false);
    expect(existingPageFor(ctx, "what is meant by roas")).toBe(
      "https://x.com/glossary/roas/",
    );
    expect(existingPageFor(ctx, "d2c packaging design")).toBeNull();
  });

  it("does not give a calculator a 'section' task for a service search", () => {
    const drafts = run([]);
    expect(
      drafts.some((d) => d.type === "new_section" && d.url?.includes("calc")),
    ).toBe(false);
  });

  it("groups missing-schema pages instead of one task each", () => {
    const pages = Array.from({ length: 14 }, (_, i) =>
      page(`https://x.com/service-${i}/`, {
        title: `Service ${i} marketing`,
        text: "marketing",
        role: "standalone",
      }),
    );
    const drafts = generateTasks(
      buildContext({
        rows: [],
        opportunities: [],
        conflicts: [],
        decay: [],
        demand: [],
        settings,
        site: {
          siteUrl: "https://x.com/",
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
        } satisfies SiteInputs,
        audit: null,
        hasGsc: false,
      }),
    ).drafts.filter((d) => d.type === "page_schema");
    expect(drafts.length).toBeLessThanOrEqual(7);
    expect(drafts.some((d) => d.key.startsWith("onpage:schema:rest:"))).toBe(
      true,
    );
  });
});
