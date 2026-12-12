import { describe, expect, it } from "vitest";
import {
  groupAiReferrals,
  groupGaPages,
  pageFlags,
} from "./pageMetrics";
import { pageKey } from "@/shared/page-key";

describe("pageKey", () => {
  it("treats host variants, trailing slashes and queries as one page", () => {
    const key = "ecommerce.socialee.in/insights/sell-on-myntra";
    expect(
      pageKey(
        "https://www.ecommerce.socialee.in/insights/sell-on-myntra/?a=1#x",
      ),
    ).toBe(key);
    expect(pageKey("/Insights/Sell-On-Myntra", "ecommerce.socialee.in")).toBe(
      key,
    );
  });
});

describe("groupGaPages", () => {
  it("averages engagement per active user across split rows", () => {
    const pages = groupGaPages([
      {
        hostName: "ecommerce.socialee.in",
        pagePath: "/a/",
        screenPageViews: 10,
        activeUsers: 4,
        userEngagementDuration: 200,
        keyEvents: 1,
      },
      {
        hostName: "www.ecommerce.socialee.in",
        pagePath: "/a",
        screenPageViews: 5,
        activeUsers: 4,
        userEngagementDuration: 100,
        keyEvents: 0,
      },
    ]);
    expect(pages.get("ecommerce.socialee.in/a")).toEqual({
      views: 15,
      activeUsers: 8,
      avgEngagementSeconds: 37.5,
      keyEvents: 1,
    });
  });
});

describe("pageFlags", () => {
  it("flags missing description, noindex and a canonical pointing elsewhere", () => {
    const flags = pageFlags({
      url: "https://a.in/x/",
      metaTitle: "ok",
      metaDescription: null,
      details: {
        canonical: "https://a.in/y/",
        robots: "noindex, follow",
        ogTitle: null,
        ogDescription: null,
        ogImage: null,
        schemaTypes: [],
        publishedAt: null,
        headings: [],
        imageCount: 2,
        imagesMissingAlt: 1,
        internalLinks: 0,
        externalLinks: 0,
      },
    });
    expect(flags).toEqual([
      "no_meta_description",
      "noindex",
      "canonical_elsewhere",
      "images_missing_alt",
    ]);
  });
});

describe("groupAiReferrals", () => {
  it("adds up visits per page and names each assistant once", () => {
    const pages = groupAiReferrals([
      {
        hostName: "a.in",
        landingPage: "/x/",
        sessionSource: "chatgpt.com",
        sessions: 3,
      },
      {
        hostName: "a.in",
        landingPage: "/x",
        sessionSource: "chat.openai.com",
        sessions: 2,
      },
      {
        hostName: "a.in",
        landingPage: "/x?utm=1",
        sessionSource: "perplexity.ai",
        sessions: 4,
      },
      {
        hostName: "a.in",
        landingPage: "/x",
        sessionSource: "google",
        sessions: 50,
      },
    ]);
    expect(pages.get("a.in/x")).toEqual({
      sessions: 9,
      bySource: [
        { source: "ChatGPT", sessions: 5 },
        { source: "Perplexity", sessions: 4 },
      ],
    });
  });
});
