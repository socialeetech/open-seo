import { describe, expect, it } from "vitest";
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

function run(
  s: SiteInputs,
  extra: Partial<Parameters<typeof buildContext>[0]> = {},
) {
  return generateTasks(
    buildContext({
      rows: [],
      opportunities: [],
      conflicts: [],
      decay: [],
      demand: [],
      settings,
      site: s,
      audit: null,
      hasGsc: true,
      ...extra,
    }),
  ).drafts;
}
const types = (d: Array<{ type: string }>) => d.map((t) => t.type);

describe("signal and trust tasks", () => {
  it("flags a busy page with no leads, but only when other pages do convert", () => {
    const s = site([
      page("https://x.com/pricing", { title: "Pricing" }),
      page("https://x.com/contact", { title: "Contact" }),
    ]);
    const engagement = new Map([
      ["x.com/pricing", { views: 400, avgSeconds: 30, keyEvents: 0 }],
      ["x.com/contact", { views: 120, avgSeconds: 30, keyEvents: 9 }],
    ]);
    const drafts = run(s, { engagement });
    expect(types(drafts)).toContain("conversion_leak");
    const quiet = run(s, {
      engagement: new Map([
        ["x.com/pricing", { views: 400, avgSeconds: 30, keyEvents: 0 }],
      ]),
    });
    expect(types(quiet)).toContain("conversion_tracking");
    expect(types(quiet)).not.toContain("conversion_leak");
  });

  it("asks for a quotable answer where Google shows an AI answer and we rank", () => {
    const drafts = run(site([page("https://x.com/a")]), {
      aiKeywords: [
        { keyword: "d2c agency", position: 6, url: "https://x.com/a" },
        { keyword: "no spot", position: null, url: null },
      ],
    });
    const ai = drafts.filter((d) => d.type === "ai_answer");
    expect(ai).toHaveLength(1);
    expect(ai[0]?.query).toBe("d2c agency");
  });

  it("turns slow pages into steps from the speed opportunities", () => {
    const drafts = run(site([page("https://x.com/a")]), {
      speed: [
        {
          url: "https://x.com/a",
          score: 31,
          lcpMs: 5200,
          rating: "poor",
          opportunities: [
            { title: "Serve images in next-gen formats", savingsMs: 1800 },
          ],
        },
      ],
    });
    const task = drafts.find((d) => d.type === "page_speed_fix");
    expect(task?.steps[0]).toContain("next-gen");
  });

  it("lists busy pages not edited in six months as one task", () => {
    const old = new Date(Date.now() - 400 * 86_400_000).toISOString();
    const s = site([
      page("https://x.com/guide", {
        title: "Guide to returns",
        type: "posts",
        modifiedAt: old,
      }),
      page("https://x.com/fresh", {
        title: "Fresh",
        type: "posts",
        modifiedAt: new Date().toISOString(),
      }),
    ]);
    const engagement = new Map([
      ["x.com/guide", { views: 300, avgSeconds: 60, keyEvents: 1 }],
      ["x.com/fresh", { views: 300, avgSeconds: 60, keyEvents: 1 }],
    ]);
    const drafts = run(s, { engagement });
    const stale = drafts.filter((d) => d.type === "refresh_stale");
    expect(stale).toHaveLength(1);
    expect(stale[0]?.steps.join(" ")).toContain("/guide");
    expect(stale[0]?.steps.join(" ")).not.toContain("/fresh");
  });

  it("asks for named authors when articles have none, and an About page when missing", () => {
    const posts = ["a", "b", "c"].map((n) =>
      page(`https://x.com/blog/${n}`, { type: "posts", title: `Post ${n}` }),
    );
    const many = Array.from({ length: 8 }, (_, i) =>
      page(`https://x.com/p${i}`),
    );
    const drafts = run(site([...posts, ...many]));
    expect(types(drafts)).toContain("author_byline");
    expect(types(drafts)).toContain("about_page");
  });
});
