import { describe, expect, it } from "vitest";
import { accessFor, parseRobots, runPageChecks } from "./aeoChecks";

describe("robots.txt", () => {
  const groups = parseRobots(`
User-agent: *
Disallow: /wp-admin/

User-agent: GPTBot
User-agent: CCBot
Disallow: /

User-agent: Claude-SearchBot
Disallow:
`);

  it("reads each crawler's own group before the wildcard", () => {
    expect(accessFor(groups, "GPTBot")).toBe("blocked");
    expect(accessFor(groups, "ccbot")).toBe("blocked");
    expect(accessFor(groups, "Claude-SearchBot")).toBe("allowed");
    expect(accessFor(groups, "OAI-SearchBot")).toBe("partly");
  });

  it("treats a site with no robots.txt rules as open", () => {
    expect(accessFor(parseRobots(""), "GPTBot")).toBe("allowed");
  });
});

describe("runPageChecks", () => {
  it("passes what the page has and fails what it lacks", () => {
    const result = runPageChecks({
      content: {
        links: [],
        text: "",
        words: 400,
        questionHeadings: 0,
        hasFaqHeading: true,
        lists: 0,
        tables: 1,
        firstParagraphWords: 90,
      },
      details: {
        canonical: null,
        robots: "index, follow",
        ogTitle: null,
        ogDescription: null,
        ogImage: null,
        schemaTypes: ["WebPage", "Article"],
        publishedAt: "2026-01-01T00:00:00",
        headings: [],
        imageCount: 2,
        imagesMissingAlt: 1,
        internalLinks: 0,
        externalLinks: 0,
      },
      inbound: 0,
    });
    expect(result).toEqual({
      indexable: true,
      typed_schema: true,
      named_author: false,
      dated: true,
      question_headings: true,
      short_opening: false,
      lists_or_tables: true,
      linked_to: false,
      image_alt: false,
    });
  });
});
