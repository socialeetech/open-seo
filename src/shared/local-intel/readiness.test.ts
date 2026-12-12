import { describe, expect, it } from "vitest";
import { aiReadiness } from "./readiness";
import { analyzeReviews } from "./reviews";

const NOW = new Date("2026-12-13T00:00:00Z");
const reviews = (n: number, replied: boolean) =>
  analyzeReviews({
    now: NOW,
    terms: [],
    reviews: Array.from({ length: n }, (_, i) => ({
      id: `r${i}`,
      stars: 5,
      comment: "",
      createdAt: new Date(NOW.getTime() - (i + 1) * 86_400_000).toISOString(),
      repliedAt: replied ? NOW.toISOString() : null,
      reviewer: null,
    })),
  });

const byId = (items: ReturnType<typeof aiReadiness>) =>
  Object.fromEntries(items.map((i) => [i.id, i.status]));

describe("aiReadiness", () => {
  it("marks everything unknown when nothing has been read", () => {
    const items = aiReadiness({
      highProfileFindings: null,
      reviews: null,
      listings: null,
      highSiteFindings: null,
      localQueries: null,
    });
    expect(new Set(items.map((i) => i.status))).toEqual(new Set(["unknown"]));
  });

  it("passes a healthy business", () => {
    const status = byId(
      aiReadiness({
        highProfileFindings: 0,
        reviews: reviews(5, true),
        listings: { present: 6, mismatches: 0 },
        highSiteFindings: 0,
        localQueries: 12,
      }),
    );
    expect(new Set(Object.values(status))).toEqual(new Set(["ok"]));
  });

  it("flags what's weak", () => {
    const status = byId(
      aiReadiness({
        highProfileFindings: 2,
        reviews: reviews(5, false),
        listings: { present: 6, mismatches: 1 },
        highSiteFindings: 1,
        localQueries: 0,
      }),
    );
    expect(new Set(Object.values(status))).toEqual(new Set(["todo"]));
  });

  it("needs both fresh and answered reviews", () => {
    const status = (n: number, replied: boolean) =>
      byId(
        aiReadiness({
          highProfileFindings: 0,
          reviews: reviews(n, replied),
          listings: null,
          highSiteFindings: null,
          localQueries: null,
        }),
      ).reviews;
    expect(status(2, true)).toBe("todo");
    expect(status(4, false)).toBe("todo");
    expect(status(4, true)).toBe("ok");
  });
});
