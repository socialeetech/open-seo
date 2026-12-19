import { describe, expect, it } from "vitest";
import { pageKey } from "@/shared/page-key";
import { buildContext } from "./context";
import { queryCoverage, revampTasks } from "./playbookRevamp";
import type { SiteInputs, SitePage } from "./types";

const page = (url: string, over: Partial<SitePage> = {}): SitePage => ({
  url,
  title: url,
  type: "pages",
  words: 900,
  metaTitle: null,
  metaDescription: null,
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

const PAGES = [
  page("https://x.com/d2c-marketing-agency/", {
    title: "D2C marketing agency",
    text: "d2c marketing agency india performance marketing",
  }),
  page("https://x.com/guide/", {
    title: "Social media tips",
    text: "tips for posting on social media",
  }),
];

function run(
  engagement: Parameters<typeof buildContext>[0]["engagement"],
  rows: Parameters<typeof buildContext>[0]["rows"] = [],
) {
  return revampTasks(
    buildContext({
      rows,
      opportunities: [],
      conflicts: [],
      decay: [],
      demand: [],
      settings: { priorityTerms: [], ignoreTerms: [] },
      site: {
        siteUrl: "https://x.com/",
        capped: false,
        pages: PAGES,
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
      engagement,
    }),
  );
}

const key = (url: string) => pageKey(url) ?? url;

describe("pages to revamp", () => {
  it("flags a page where search visitors leave at once", () => {
    const tasks = run(
      new Map([
        [
          key("https://x.com/guide/"),
          {
            views: 400,
            avgSeconds: 40,
            keyEvents: 0,
            sessions: 300,
            engagementRate: 0.2,
          },
        ],
      ]),
    );
    expect(tasks).toHaveLength(1);
    expect(tasks[0]?.type).toBe("page_revamp");
    expect(tasks[0]?.source).toBe("ga4");
    expect(tasks[0]?.evidence[0]).toContain("80%");
  });

  it("flags very short visits and low scroll depth, but not when scroll is unknown", () => {
    const base = { views: 500, keyEvents: 0 };
    const tasks = run(
      new Map([
        [
          key("https://x.com/guide/"),
          { ...base, avgSeconds: 6, scrollRate: 0.1 },
        ],
        [
          key("https://x.com/d2c-marketing-agency/"),
          { ...base, avgSeconds: 90, scrollRate: null },
        ],
      ]),
    );
    expect(tasks).toHaveLength(1);
    expect(tasks[0]?.url).toBe("https://x.com/guide/");
    expect(tasks[0]?.evidence.join(" ")).toMatch(/6s/);
    expect(tasks[0]?.evidence.join(" ")).toMatch(/10%/);
  });

  it("flags a page whose top search the page barely covers", () => {
    const tasks = run(new Map(), [
      {
        query: "instagram reels pricing for restaurants",
        page: "https://x.com/guide/",
        clicks: 2,
        impressions: 900,
        position: 12,
      },
    ]);
    expect(tasks).toHaveLength(1);
    expect(tasks[0]?.source).toBe("gsc");
    expect(tasks[0]?.title).toContain("barely covers");
  });

  it("leaves healthy pages alone", () => {
    const tasks = run(
      new Map([
        [
          key("https://x.com/guide/"),
          {
            views: 400,
            avgSeconds: 70,
            keyEvents: 2,
            sessions: 300,
            engagementRate: 0.7,
            scrollRate: 0.5,
          },
        ],
      ]),
      [
        {
          query: "social media tips",
          page: "https://x.com/guide/",
          clicks: 40,
          impressions: 900,
          position: 6,
        },
      ],
    );
    expect(tasks).toHaveLength(0);
  });

  it("scores how much of a search a page covers", () => {
    const p = PAGES[0];
    if (!p) throw new Error("missing page");
    expect(queryCoverage(p, "d2c marketing agency")).toBe(1);
    expect(queryCoverage(p, "reels pricing restaurants")).toBe(0);
  });
});
