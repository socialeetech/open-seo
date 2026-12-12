import { describe, expect, it } from "vitest";
import { reviewsResponseSchema, toReviews } from "./parse";

const parse = (raw: unknown) => toReviews(reviewsResponseSchema.parse(raw));

describe("toReviews", () => {
  it("reads stars, replies and Google's own totals", () => {
    const out = parse({
      averageRating: 4.6,
      totalReviewCount: 87,
      reviews: [
        {
          reviewId: "a",
          reviewer: { displayName: "Asha Patel" },
          starRating: "FIVE",
          comment: "Lovely",
          createTime: "2026-12-01T10:00:00Z",
          reviewReply: {
            comment: "Thanks",
            updateTime: "2026-12-02T09:00:00Z",
          },
        },
        {
          reviewId: "b",
          starRating: "TWO",
          createTime: "2026-11-20T10:00:00Z",
        },
      ],
    });
    expect(out.averageRating).toBe(4.6);
    expect(out.totalReviews).toBe(87);
    expect(out.reviews).toEqual([
      {
        id: "a",
        stars: 5,
        comment: "Lovely",
        createdAt: "2026-12-01T10:00:00Z",
        repliedAt: "2026-12-02T09:00:00Z",
        reviewer: "Asha Patel",
      },
      {
        id: "b",
        stars: 2,
        comment: "",
        createdAt: "2026-11-20T10:00:00Z",
        repliedAt: null,
        reviewer: null,
      },
    ]);
  });

  it("keeps the reviewer's own words when Google adds a translation", () => {
    const out = parse({
      reviews: [
        {
          reviewId: "t",
          starRating: "FOUR",
          createTime: "2026-12-01T10:00:00Z",
          comment: "(Translated by Google) Very good\n\n(Original)\nબહુ સરસ",
        },
      ],
    });
    expect(out.reviews[0]?.comment).toBe("બહુ સરસ");
  });

  it("skips reviews it can't count and copes with an empty answer", () => {
    const out = parse({
      reviews: [
        {
          reviewId: "x",
          starRating: "STAR_RATING_UNSPECIFIED",
          createTime: "2026-12-01T00:00:00Z",
        },
        { starRating: "FIVE", createTime: "2026-12-01T00:00:00Z" },
        { reviewId: "y", starRating: "FIVE" },
      ],
    });
    expect(out.reviews).toEqual([]);
    expect(parse({})).toEqual({
      reviews: [],
      averageRating: null,
      totalReviews: null,
    });
  });
});
