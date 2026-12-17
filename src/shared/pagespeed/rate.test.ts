import { describe, expect, it } from "vitest";
import { overallRating, rateCls, rateInp, rateLcp, rateScore } from "./rate";

describe("ratings", () => {
  it("uses Google's bands", () => {
    expect(rateScore(95)).toBe("good");
    expect(rateScore(70)).toBe("needs_work");
    expect(rateScore(30)).toBe("poor");
    expect(rateLcp(2500)).toBe("good");
    expect(rateLcp(4001)).toBe("poor");
    expect(rateInp(300)).toBe("needs_work");
    expect(rateCls(260)).toBe("poor");
    expect(rateScore(null)).toBeNull();
  });

  it("prefers real-user numbers over the lab score", () => {
    expect(
      overallRating({
        score: 40,
        fieldLcpMs: 1800,
        fieldInpMs: 150,
        fieldClsMilli: 20,
      }),
    ).toBe("good");
    expect(
      overallRating({
        score: 95,
        fieldLcpMs: 5000,
        fieldInpMs: null,
        fieldClsMilli: null,
      }),
    ).toBe("poor");
    expect(
      overallRating({
        score: 60,
        fieldLcpMs: null,
        fieldInpMs: null,
        fieldClsMilli: null,
      }),
    ).toBe("needs_work");
  });
});
