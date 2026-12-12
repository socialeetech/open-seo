import { describe, expect, it } from "vitest";
import {
  analyzeReviews,
  replyStarter,
  reviewTasks,
  type Review,
} from "./reviews";

const NOW = new Date("2026-12-13T00:00:00Z");
const scope = { trackerId: "t1", label: null, website: null };

function review(over: Partial<Review> & { daysAgo: number }): Review {
  const { daysAgo, ...rest } = over;
  return {
    id: `r${daysAgo}-${rest.stars ?? 5}`,
    stars: 5,
    comment: "",
    createdAt: new Date(NOW.getTime() - daysAgo * 86_400_000).toISOString(),
    repliedAt: null,
    reviewer: null,
    ...rest,
  };
}

const stats = (reviews: Review[], terms: string[] = []) =>
  analyzeReviews({ reviews, terms, now: NOW });

describe("analyzeReviews", () => {
  it("counts reviews by age and rating", () => {
    const s = stats([
      review({ daysAgo: 3, stars: 5 }),
      review({ daysAgo: 40, stars: 4 }),
      review({ daysAgo: 200, stars: 1 }),
    ]);
    expect(s.total).toBe(3);
    expect(s.average).toBe(3.33);
    expect(s.distribution).toEqual([1, 0, 0, 1, 1]);
    expect([s.last30, s.last90, s.last365]).toEqual([1, 2, 3]);
    expect(s.daysSinceLast).toBe(3);
  });

  it("works out the reply rate and lists what's unanswered, newest first", () => {
    const s = stats([
      review({ daysAgo: 10, stars: 2 }),
      review({ daysAgo: 5, stars: 5, repliedAt: "2026-12-09T00:00:00Z" }),
      review({ daysAgo: 20, stars: 5 }),
    ]);
    expect(s.responseRate).toBeCloseTo(1 / 3);
    expect(s.unanswered.map((r) => r.id)).toEqual(["r10-2", "r20-5"]);
    expect(s.unansweredLow.map((r) => r.id)).toEqual(["r10-2"]);
  });

  it("counts mentions once per review and ignores repeated terms", () => {
    const s = stats(
      [
        review({ daysAgo: 1, comment: "Best IVF clinic in Navrangpura" }),
        review({ daysAgo: 2, comment: "Good ivf, ivf, ivf" }),
        review({ daysAgo: 3, comment: "Friendly staff" }),
      ],
      ["IVF", "ivf", "Navrangpura", " "],
    );
    expect(s.mentions).toEqual([
      { term: "IVF", count: 2 },
      { term: "Navrangpura", count: 1 },
    ]);
  });

  it("handles a profile with no reviews", () => {
    const s = stats([]);
    expect(s.average).toBeNull();
    expect(s.responseRate).toBeNull();
    expect(s.daysSinceLast).toBeNull();
    expect(reviewTasks(scope, s)).toEqual([]);
  });
});

describe("reviewTasks", () => {
  it("asks for replies to unanswered low-star reviews first", () => {
    const tasks = reviewTasks(
      scope,
      stats([review({ daysAgo: 2, stars: 1, comment: "Rude staff" })]),
    );
    const low = tasks.find((t) => t.key === "local:t1:reviews:reply-low");
    expect(low?.priority).toBeGreaterThan(70);
    expect(low?.source).toBe("reviews");
    expect(low?.evidence[0]).toContain("Rude staff");
  });

  it("flags a low reply rate and stale reviews, but not a healthy profile", () => {
    const poor = reviewTasks(
      scope,
      stats([review({ daysAgo: 100 }), review({ daysAgo: 120 })]),
    );
    expect(poor.map((t) => t.key)).toEqual(
      expect.arrayContaining([
        "local:t1:reviews:reply-rate",
        "local:t1:reviews:stale",
      ]),
    );
    const healthy = reviewTasks(
      scope,
      stats([
        review({
          daysAgo: 2,
          repliedAt: "2026-12-12T00:00:00Z",
          comment: "Great",
        }),
        review({
          daysAgo: 9,
          repliedAt: "2026-12-05T00:00:00Z",
          comment: "Lovely",
        }),
      ]),
    );
    expect(healthy).toEqual([]);
  });

  it("asks for written reviews only when there are enough to judge", () => {
    const many = Array.from({ length: 12 }, (_, i) =>
      review({
        daysAgo: i + 1,
        stars: 5,
        repliedAt: "2026-12-12T00:00:00Z",
        id: `x${i}`,
      }),
    );
    expect(reviewTasks(scope, stats(many)).map((t) => t.key)).toContain(
      "local:t1:reviews:text",
    );
    expect(
      reviewTasks(scope, stats(many.slice(0, 5))).map((t) => t.key),
    ).not.toContain("local:t1:reviews:text");
  });
});

describe("replyStarter", () => {
  it("changes tone with the rating and uses the first name", () => {
    const happy = replyStarter(
      review({ daysAgo: 1, stars: 5, reviewer: "Asha Patel" }),
      "Acme",
    );
    expect(happy).toContain("Hi Asha,");
    expect(happy).toContain("Acme");
    const sad = replyStarter(review({ daysAgo: 1, stars: 1 }), "Acme");
    expect(sad.startsWith("Hello,")).toBe(true);
    expect(sad).toContain("sorry");
  });
});
