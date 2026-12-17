import { describe, expect, it } from "vitest";
import { parsePageSpeed } from "./pagespeed";

describe("parsePageSpeed", () => {
  it("reads lab numbers, real-user numbers and the biggest fixes", () => {
    const reading = parsePageSpeed({
      lighthouseResult: {
        categories: { performance: { score: 0.64 } },
        audits: {
          "largest-contentful-paint": { numericValue: 3120.4 },
          "first-contentful-paint": { numericValue: 1500 },
          "total-blocking-time": { numericValue: 210 },
          "cumulative-layout-shift": { numericValue: 0.123 },
          "unused-javascript": {
            title: "Reduce unused JavaScript",
            details: { type: "opportunity", overallSavingsMs: 1800 },
          },
          "render-blocking-resources": {
            title: "Eliminate render-blocking resources",
            details: { type: "opportunity", overallSavingsMs: 600 },
          },
          tiny: {
            title: "Tiny win",
            details: { type: "opportunity", overallSavingsMs: 20 },
          },
        },
      },
      loadingExperience: {
        metrics: {
          LARGEST_CONTENTFUL_PAINT_MS: { percentile: 2900 },
          CUMULATIVE_LAYOUT_SHIFT_SCORE: { percentile: 8 },
        },
      },
    });
    expect(reading.score).toBe(64);
    expect(reading.lcpMs).toBe(3120);
    expect(reading.clsMilli).toBe(123);
    expect(reading.fieldLcpMs).toBe(2900);
    expect(reading.fieldClsMilli).toBe(80);
    expect(reading.fieldInpMs).toBeNull();
    expect(reading.opportunities.map((o) => o.title)).toEqual([
      "Reduce unused JavaScript",
      "Eliminate render-blocking resources",
    ]);
  });
});
