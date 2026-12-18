import { describe, expect, it } from "vitest";
import type { Row } from "@/shared/seo-plan/types";
import { buildContext, generateTasks } from "./index";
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
const site = (
  pages: SitePage[],
  edges: SiteInputs["edges"] = [],
): SiteInputs => ({
  siteUrl: "https://x.com/",
  capped: false,
  pages,
  edges,
  site: {
    robotsFound: true,
    crawlers: [],
    sitemaps: [],
    sitemapReachable: true,
    indexnow: "found",
  },
});
const row = (q: string, p: string, i: number): Row => ({
  query: q,
  page: p,
  clicks: 1,
  impressions: i,
  position: 8,
});

function run(input: {
  rows?: Row[];
  site: SiteInputs;
  extra?: Partial<Parameters<typeof buildContext>[0]>;
}) {
  const rows = input.rows ?? [];
  return generateTasks(
    buildContext({
      rows,
      opportunities: [],
      conflicts: [],
      decay: [],
      demand: [],
      settings,
      site: input.site,
      audit: null,
      hasGsc: rows.length > 0,
      ...input.extra,
    }),
  ).drafts;
}

const PILLAR = "https://x.com/digital-marketing-nutraceutical";

describe("playbook tasks", () => {
  it("asks for a supporting page for a pillar when a related how-to search has no page", () => {
    const drafts = run({
      site: site([
        page(PILLAR, {
          title: "Digital marketing for nutraceutical brands",
          role: "hub",
        }),
      ]),
      rows: [
        row(
          "social media best practices for nutraceutical brands",
          PILLAR,
          120,
        ),
      ],
    });
    const task = drafts.find((d) => d.type === "support_page");
    expect(task?.title).toContain("Social media best practices");
    expect(task?.url).toBe(PILLAR);
    expect(task?.steps.join(" ")).toContain("pillar");
  });

  it("does not ask for a page that already exists", () => {
    const drafts = run({
      site: site([
        page(PILLAR, {
          title: "Digital marketing for nutraceutical brands",
          role: "hub",
        }),
        page("https://x.com/social-media-best-practices-nutraceutical", {
          title: "Social media best practices for nutraceutical brands",
        }),
      ]),
      rows: [
        row(
          "social media best practices for nutraceutical brands",
          PILLAR,
          120,
        ),
      ],
    });
    expect(drafts.some((d) => d.type === "support_page")).toBe(false);
  });

  it("lists real questions to add as FAQs", () => {
    const url = "https://x.com/guide";
    const drafts = run({
      site: site([page(url)]),
      rows: [
        row("what is a d2c agency", url, 40),
        row("how much does a d2c agency cost", url, 25),
        row("d2c agency", url, 500),
      ],
    });
    const task = drafts.find((d) => d.type === "faq_add");
    expect(task?.title).toBe("Add 2 FAQs to /guide");
    expect(task?.steps.join(" ")).toContain("What is a d2c agency?");
  });

  it("gives a copy-ready schema step for a blog post with none", () => {
    const url = "https://x.com/post-a";
    const drafts = run({
      site: site([page(url, { type: "posts", title: "Post A" })]),
      rows: [row("post a", url, 50)],
    });
    const task = drafts.find((d) => d.type === "page_schema");
    expect(task?.steps[0]).toContain('"@type":"Article"');
  });

  it("skips schema the page already has", () => {
    const url = "https://x.com/post-a";
    const drafts = run({
      site: site([
        page(url, { type: "posts", title: "Post A", schemaTypes: ["Article"] }),
      ]),
      rows: [row("post a", url, 50)],
    });
    expect(drafts.some((d) => d.type === "page_schema")).toBe(false);
  });

  it("asks for case studies when there are few, and says when readers stay longer", () => {
    const cs = "https://x.com/case-study-a";
    const other = "https://x.com/services";
    const drafts = run({
      site: site([page(cs, { title: "Case study A" }), page(other)]),
      extra: {
        engagement: new Map([
          ["x.com/case-study-a", { views: 90, avgSeconds: 120, keyEvents: 0 }],
          ["x.com/services", { views: 200, avgSeconds: 40, keyEvents: 0 }],
        ]),
      },
    });
    const task = drafts.find((d) => d.type === "case_study");
    expect(task?.evidence.join(" ")).toContain("120s against 40s");
  });

  it("flags topics several competitors cover that the site barely does", () => {
    const drafts = run({
      site: site([page("https://x.com/about")]),
      extra: {
        competitorTitles: [
          { domain: "a.com", title: "AI automation in marketing: a guide" },
          { domain: "b.com", title: "Why AI automation helps teams" },
          { domain: "c.com", title: "AI automation tools reviewed" },
        ],
      },
    });
    const task = drafts.find((d) => d.type === "topic_depth");
    expect(task?.title).toContain("ai automation");
    expect(task?.title).toContain("3 competitors");
  });

  it("points the Google profile at a location page, not the home page", () => {
    const loc = "https://x.com/ahmedabad";
    const drafts = run({
      site: site([page("https://x.com/", { role: "home" }), page(loc)]),
      extra: {
        gbp: [
          {
            name: "t1",
            title: "Socialee",
            website: "https://x.com/",
            places: ["ahmedabad", "gujarat"],
          },
        ],
      },
    });
    const task = drafts.find((d) => d.type === "gbp_landing");
    expect(task?.title).toContain("/ahmedabad");
  });
});
