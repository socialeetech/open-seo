import { describe, expect, it } from "vitest";
import type { Row } from "@/shared/seo-plan/types";
import { findConflicts } from "@/shared/seo-plan/cannibalisation";
import { findDecay } from "@/shared/seo-plan/decay";
import { findOpportunities } from "@/shared/seo-plan/opportunities";
import { impactOf, measure } from "./impact";
import { buildContext, generateTasks } from "./index";
import type { AuditInputs, SiteInputs, SitePage } from "./types";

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
  siteUrl: "https://x.com",
  capped: false,
  pages,
  edges,
  site: {
    robotsFound: true,
    crawlers: [
      {
        agent: "OAI-SearchBot",
        owner: "OpenAI",
        use: "search",
        access: "blocked",
      },
      { agent: "GPTBot", owner: "OpenAI", use: "training", access: "blocked" },
    ],
    sitemaps: [],
    sitemapReachable: true,
    indexnow: "found",
  },
});
const row = (q: string, p: string, c: number, i: number, pos: number): Row => ({
  query: q,
  page: p,
  clicks: c,
  impressions: i,
  position: pos,
});

function run(input: {
  rows?: Row[];
  prev?: Row[];
  site?: SiteInputs | null;
  audit?: AuditInputs | null;
}) {
  const rows = input.rows ?? [];
  const prev = input.prev ?? [];
  const opportunities = findOpportunities({
    current: rows,
    previous: prev,
    demand: [],
    settings,
  });
  return generateTasks(
    buildContext({
      rows,
      opportunities,
      conflicts: findConflicts({ current: rows, settings }),
      decay: findDecay({ current: rows, previous: prev }),
      demand: [],
      settings,
      site: input.site ?? null,
      audit: input.audit ?? null,
      hasGsc: rows.length > 0,
    }),
  );
}

describe("generateTasks", () => {
  it("raises on-page hygiene tasks, with traffic pages on their own", () => {
    const busy = "https://x.com/busy";
    const { drafts } = run({
      rows: [row("busy topic", busy, 5, 400, 9)],
      site: site([
        page(busy, { metaDescription: null }),
        page("https://x.com/b", { metaDescription: null }),
        page("https://x.com/c", { metaDescription: null }),
      ]),
    });
    const keys = drafts.map((d) => d.key);
    expect(keys).toContain(`onpage:no_meta_description:x.com/busy`);
    expect(keys).toContain("onpage:no_meta_description:rest");
    const grouped = drafts.find(
      (d) => d.key === "onpage:no_meta_description:rest",
    );
    expect(grouped?.title).toContain("2 pages");
  });

  it("suggests which pages should link to an orphan", () => {
    const orphan = page("https://x.com/ivf-cost", {
      title: "IVF cost guide",
      inbound: 0,
      outbound: 2,
    });
    const related = page("https://x.com/ivf", {
      title: "IVF treatment",
      text: "Our ivf cost depends on the cycle. Learn about ivf treatment.",
      inbound: 6,
    });
    const { drafts } = run({ site: site([orphan, related]) });
    const task = drafts.find((d) => d.key === "links:orphan:x.com/ivf-cost");
    expect(task).toBeTruthy();
    expect(task?.steps.join(" ")).toContain("/ivf");
  });

  it("flags blocked search crawlers and ignores training bots", () => {
    const { drafts } = run({ site: site([page("https://x.com/")]) });
    const keys = drafts.map((d) => d.key);
    expect(keys).toContain("technical:robots:OAI-SearchBot");
    expect(keys).not.toContain("technical:robots:GPTBot");
  });

  it("turns audit findings into one task per type and skips ones the page read covers", () => {
    const audit: AuditInputs = {
      completedAt: "2026-12-10T00:00:00Z",
      issues: [
        {
          type: "broken-internal-link",
          severity: "critical",
          url: "https://x.com/a",
          detail: null,
        },
        {
          type: "broken-internal-link",
          severity: "critical",
          url: "https://x.com/b",
          detail: null,
        },
        {
          type: "missing-meta-description",
          severity: "warning",
          url: "https://x.com/a",
          detail: null,
        },
      ],
      speed: [],
    };
    const withSite = run({ site: site([page("https://x.com/")]), audit });
    expect(
      withSite.drafts.some(
        (d) => d.key === "technical:audit:broken-internal-link",
      ),
    ).toBe(true);
    expect(
      withSite.drafts.some(
        (d) => d.key === "onpage:audit:missing-meta-description",
      ),
    ).toBe(false);
    const noSite = run({ audit });
    expect(
      noSite.drafts.some(
        (d) => d.key === "onpage:audit:missing-meta-description",
      ),
    ).toBe(true);
  });

  it("asks for a slow page to be sped up", () => {
    const audit: AuditInputs = {
      completedAt: null,
      issues: [],
      speed: [
        {
          url: "https://x.com/slow",
          strategy: "mobile",
          performance: 31,
          lcpMs: 6200,
          cls: 0.02,
          inpMs: 100,
        },
        {
          url: "https://x.com/fine",
          strategy: "mobile",
          performance: 90,
          lcpMs: 1500,
          cls: 0,
          inpMs: 80,
        },
      ],
    };
    const { drafts } = run({ audit });
    expect(drafts.filter((d) => d.type === "speed")).toHaveLength(1);
  });

  it("keeps every detected key even when the list is cut for size", () => {
    const pages = Array.from({ length: 80 }, (_, i) =>
      page(`https://x.com/p${i}`, { inbound: 0, title: `topic ${i}` }),
    );
    const out = run({ site: site(pages) });
    expect(out.drafts.length).toBeLessThan(out.detectedKeys.length);
    expect(
      out.drafts.filter((d) => d.category === "links").length,
    ).toBeLessThanOrEqual(40);
  });

  it("ranks by priority within a category", () => {
    const { drafts } = run({
      site: site([page("https://x.com/", { metaDescription: null, h1: 0 })]),
    });
    const onpage = drafts.filter((d) => d.category === "onpage");
    for (let i = 1; i < onpage.length; i++)
      expect(onpage[i - 1].priority).toBeGreaterThanOrEqual(onpage[i].priority);
  });
});

describe("impact", () => {
  const window = { start: "2026-11-15", end: "2026-12-12" };
  const before = measure(
    [
      row("a", "https://x.com/p", 10, 200, 8),
      row("b", "https://x.com/p/", 5, 100, 14),
    ],
    "https://www.x.com/p",
    null,
    window,
  );

  it("measures one page across spellings of its address", () => {
    expect(before.clicks).toBe(15);
    expect(before.impressions).toBe(300);
    expect(before.position).toBeCloseTo((8 * 200 + 14 * 100) / 300, 5);
  });

  it("can narrow to one search", () => {
    const one = measure(
      [
        row("a", "https://x.com/p", 10, 200, 8),
        row("b", "https://x.com/p", 5, 100, 14),
      ],
      "https://x.com/p",
      "B",
      window,
    );
    expect(one.clicks).toBe(5);
  });

  it("waits for 28 full days of data before judging", () => {
    const out = impactOf(
      before,
      before,
      "2026-12-10T00:00:00Z",
      new Date("2026-12-13T00:00:00Z"),
    );
    expect(out).toEqual({ ready: false, daysLeft: 28 });
  });

  it("calls a clear gain up and a clear loss down", () => {
    const now = { ...before, clicks: 40, position: 6 };
    const up = impactOf(
      before,
      now,
      "2026-11-01T00:00:00Z",
      new Date("2026-12-13T00:00:00Z"),
    );
    expect(up).toMatchObject({ ready: true, verdict: "up", clicks: 25 });
    const down = impactOf(
      before,
      { ...before, clicks: 2, position: 12 },
      "2026-11-01T00:00:00Z",
      new Date("2026-12-13T00:00:00Z"),
    );
    expect(down).toMatchObject({ ready: true, verdict: "down" });
  });

  it("reports small changes as flat", () => {
    const out = impactOf(
      before,
      { ...before, clicks: before.clicks + 1 },
      "2026-11-01T00:00:00Z",
      new Date("2026-12-13T00:00:00Z"),
    );
    expect(out).toMatchObject({ verdict: "flat" });
  });

  it("returns nothing when the task was never baselined", () => {
    expect(
      impactOf(null, before, "2026-11-01T00:00:00Z", new Date()),
    ).toBeNull();
  });
});
