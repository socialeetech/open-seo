import { describe, expect, it } from "vitest";
import { buildTargets, classify, siteBlockers } from "./targets";

const row = (
  query: string,
  page: string | null,
  impressions: number,
  position: number | null,
  source: "google" | "bing" = "google",
) => ({
  query,
  page,
  clicks: 0,
  impressions,
  position,
  source,
});

describe("AI answer targets", () => {
  it("picks out the questions, best-of lists and comparisons", () => {
    expect(classify("how to clean a laptop sleeve")).toBe("question");
    expect(classify("best bag brands in india")).toBe("best-of");
    expect(classify("sleeve vs backpack")).toBe("comparison");
    expect(classify("laptop skins")).toBeNull();
  });

  it("tells a missing page from a weak answer and lists the fix", () => {
    const targets = buildTargets({
      rows: [
        row(
          "how to measure laptop size",
          "https://www.x.com/blog/measure/",
          200,
          6,
        ),
        row("how to clean a canvas sleeve", null, 40, 5, "bing"),
      ],
      checksByPage: new Map([
        [
          "x.com/blog/measure",
          { short_opening: false, question_headings: true },
        ],
      ]),
    });
    expect(targets.map((t) => t.state)).toEqual(["weak_answer", "no_page"]);
    expect(targets[0].fixes[0]).toMatch(/first 60 words/);
    expect(targets[0].publishOn.length).toBeGreaterThan(0);
  });

  it("sends best-of questions to lists and threads, not just the own page", () => {
    const [target] = buildTargets({
      rows: [row("best laptop sleeves in india", null, 300, 14)],
      checksByPage: null,
    });
    expect(target.publishOn.join(" ")).toMatch(/roundups/);
  });

  it("flags a crawler that is shut out", () => {
    const blockers = siteBlockers({
      crawlers: [
        {
          agent: "OAI-SearchBot",
          owner: "OpenAI",
          use: "search",
          access: "blocked",
        },
      ],
      indexnow: "found",
      sitemapReachable: true,
    });
    expect(blockers).toHaveLength(1);
  });
});
