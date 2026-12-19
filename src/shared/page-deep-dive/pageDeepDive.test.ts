import { describe, expect, it } from "vitest";
import {
  buildFunnel,
  changeEffects,
  findings,
  mergeDays,
  type DayPoint,
  type FindingInput,
} from "./analysis";
import { linksToPage } from "./inboundLinks";
import { classifyReferrer, summariseReferrers } from "./referrers";

describe("classifyReferrer", () => {
  it("sorts referrers by who they are", () => {
    expect(classifyReferrer("", "x.com").kind).toBe("direct");
    expect(classifyReferrer("https://www.google.com/", "x.com").kind).toBe(
      "search",
    );
    expect(classifyReferrer("https://chatgpt.com/", "x.com").kind).toBe("ai");
    expect(classifyReferrer("https://l.instagram.com/x", "x.com").kind).toBe(
      "social",
    );
    expect(classifyReferrer("https://blog.example.org/a", "x.com").kind).toBe(
      "other",
    );
    const own = classifyReferrer("https://www.x.com/a/?utm=1", "x.com");
    expect(own).toMatchObject({ kind: "internal", key: "x.com/a" });
  });
});

describe("summariseReferrers", () => {
  it("separates your own pages, outside sites and reloads", () => {
    const summary = summariseReferrers(
      [
        { referrer: "https://x.com/home/", views: 30 },
        { referrer: "https://x.com/page/", views: 5 },
        { referrer: "https://www.google.com/", views: 50 },
        { referrer: "", views: 20 },
      ],
      "x.com",
      "x.com/page",
    );
    expect(summary.total).toBe(100);
    expect(summary.selfViews).toBe(5);
    expect(summary.internal).toEqual([{ key: "x.com/home", views: 30 }]);
    expect(summary.byKind[0]).toMatchObject({ kind: "search", share: 0.5 });
    expect(summary.outside[0]?.host).toBe("google.com");
  });
});

describe("buildFunnel", () => {
  it("gives each step's share of the one before and skips unknown steps", () => {
    const steps = buildFunnel({
      impressions: 1000,
      clicks: 50,
      organicVisits: 40,
      engagedVisits: null,
      leads: 2,
    });
    expect(steps.map((s) => s.key)).toEqual([
      "impressions",
      "clicks",
      "visits",
      "leads",
    ]);
    expect(steps[1]?.rate).toBe(0.05);
    expect(steps[2]?.rate).toBe(0.8);
    expect(steps[3]?.rate).toBe(0.05);
  });
});

const days = (n: number, clicks: (i: number) => number): DayPoint[] =>
  Array.from({ length: n }, (_, i) => ({
    date: new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10),
    clicks: clicks(i),
    impressions: clicks(i) * 10,
    views: null,
    landings: null,
  }));

describe("changeEffects", () => {
  it("compares the days either side of a change and skips ones without room", () => {
    const series = days(40, (i) => (i < 20 ? 1 : 3));
    const out = changeEffects(series, [
      { date: "2026-11-21", label: "Rewrote title", scope: "page" },
      { date: "2026-11-30", label: "Too late to read", scope: "page" },
      { date: "2026-11-03", label: "Too early to read", scope: "site" },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ clicksBefore: 14, clicksAfter: 42 });
  });
});

describe("mergeDays", () => {
  it("fills quiet days with zero and leaves days not reported yet empty", () => {
    const merged = mergeDays(
      [
        { date: "2026-11-01", clicks: 2, impressions: 20 },
        { date: "2026-11-02", clicks: 1, impressions: 9 },
      ],
      [
        { date: "2026-11-01", views: 5, landings: 3 },
        { date: "2026-11-03", views: 1, landings: 1 },
      ],
    );
    expect(merged.map((d) => d.date)).toEqual([
      "2026-11-01",
      "2026-11-02",
      "2026-11-03",
    ]);
    expect(merged[1]).toMatchObject({ views: 0, clicks: 1 });
    expect(merged[2]).toMatchObject({ views: 1, clicks: null });
  });
});

const base: FindingInput = {
  position: null,
  impressions: null,
  clicks: null,
  organicVisits: null,
  organicEngagementRate: null,
  landingSeconds: null,
  pageSeconds: null,
  views: null,
  landings: null,
  scrollRate: null,
  keyEvents: null,
  internalShare: null,
  topChannelShare: null,
  topChannel: null,
  deviceGap: null,
};

describe("findings", () => {
  it("says nothing when there is nothing to say", () => {
    expect(findings(base)).toEqual([]);
  });

  it("flags a title that doesn't earn clicks, lost clicks and no leads", () => {
    const titles = findings({
      ...base,
      position: 3,
      impressions: 5000,
      clicks: 40,
      organicVisits: 20,
      views: 300,
      keyEvents: 0,
    }).map((f) => f.title);
    expect(titles).toContain("The page is seen but rarely clicked");
    expect(titles).toContain("Clicks aren't turning into visits");
    expect(titles).toContain("Visits, but no leads");
  });

  it("praises a page where search visitors stay", () => {
    const out = findings({
      ...base,
      organicVisits: 80,
      organicEngagementRate: 0.8,
    });
    expect(out[0]?.tone).toBe("good");
  });
});

describe("linksToPage", () => {
  it("lists who links here and busy pages that name it without linking", () => {
    const nodes = ["a", "b", "c", "target"].map((slug) => ({
      url: `https://x.com/${slug}/`,
      title: slug === "target" ? "Linkedin ads simulator" : slug,
      section: "",
      inbound: 0,
      outbound: 0,
      role: "standalone" as const,
    }));
    const out = linksToPage({
      nodes,
      edges: [
        {
          from: "https://x.com/a/",
          to: "https://x.com/target/",
          anchor: "sim",
        },
      ],
      texts: [
        { url: "https://x.com/a/", text: "try the linkedin ads simulator" },
        {
          url: "https://x.com/b/",
          text: "Our linkedin ads simulator is free.",
        },
        { url: "https://x.com/c/", text: "nothing relevant" },
      ],
      targetUrl: "https://x.com/target/",
      views: new Map([["x.com/b", 10]]),
    });
    expect(out.linking.map((l) => l.url)).toEqual(["https://x.com/a/"]);
    expect(out.ideas.map((i) => i.url)).toEqual(["https://x.com/b/"]);
    expect(out.ideas[0]?.context).toContain("linkedin ads simulator");
  });
});
