import { describe, expect, it } from "vitest";
import { weakestCheck } from "./meta";
import { buildPageScorecard } from "./scorecard";
import type { PageScoreInput } from "./types";

const NOW = new Date("2026-12-21T00:00:00Z");

const search = {
  impressions: 2000,
  clicks: 160,
  position: 3.2,
  previousImpressions: 1800,
};

const good: PageScoreInput = {
  url: "https://example.com/d2c-marketing-agency/",
  wpType: "page",
  title: "D2C marketing agency in India",
  metaTitle: "D2C Marketing Agency in India | Example",
  metaDescription:
    "We run paid, creative and retention for D2C brands across India, with fees tied to the revenue we help you grow.",
  wordCount: 1800,
  modifiedAt: "2026-11-30T00:00:00Z",
  details: {
    canonical: "https://example.com/d2c-marketing-agency/",
    robots: "index, follow",
    schemaTypes: ["WebPage", "FAQPage"],
    publishedAt: "2026-01-10T00:00:00Z",
    headings: [
      { level: 2, text: "How we charge" },
      { level: 2, text: "What you get" },
      { level: 2, text: "Results" },
    ],
    imageCount: 4,
    imagesMissingAlt: 0,
    internalLinks: 8,
  },
  search,
  analytics: { sessions: 300, engagedSessions: 210 },
  speed: { score: 82, fieldLcpMs: 2100, fieldInpMs: 150, fieldClsMilli: 40 },
  now: NOW,
};

describe("buildPageScorecard", () => {
  it("scores a well-built, well-ranking page as strong", () => {
    const card = buildPageScorecard(good);
    expect(card.label).toBe("Strong");
    expect(card.score).toBeGreaterThanOrEqual(90);
  });

  it("scores a noindex page low and puts the fix first", () => {
    const card = buildPageScorecard({
      ...good,
      details: good.details && { ...good.details, robots: "noindex, follow" },
    });
    expect(card.score).toBeLessThan(buildPageScorecard(good).score ?? 0);
    expect(card.actions[0]?.checkId).toBe("indexable");
  });

  it("leaves unread checks out of the total instead of counting them as zero", () => {
    const searchOnly = buildPageScorecard({
      ...good,
      wpType: null,
      details: null,
      metaTitle: null,
      metaDescription: null,
      wordCount: null,
      modifiedAt: null,
    });
    expect(searchOnly.skipped).toContain("Links to related pages");
    expect(searchOnly.score).toBeGreaterThan(80);
  });

  it("reads clicks against where the page ranks", () => {
    const poorCtr = buildPageScorecard({
      ...good,
      search: { ...search, clicks: 10 },
    });
    const ctr = poorCtr.checks.find((c) => c.id === "ctr");
    expect(ctr?.points).toBeLessThan(0.3);
    expect(poorCtr.focus).toMatch(/title and description/);
  });

  it("leaves impressions trend unread when the earlier period is too small", () => {
    const card = buildPageScorecard({
      ...good,
      search: { ...search, previousImpressions: 20 },
    });
    expect(card.checks.find((c) => c.id === "momentum")?.points).toBeNull();
  });
});

describe("weakestCheck", () => {
  it("names the check that costs the most points", () => {
    expect(weakestCheck({ title: 100, indexable: 0, ctr: 50 })?.id).toBe(
      "indexable",
    );
    expect(weakestCheck({ title: 100 })).toBeNull();
  });
});
