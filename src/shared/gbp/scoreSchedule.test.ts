import { describe, expect, it } from "vitest";
import {
  cycleKey,
  cycleStart,
  nextCycleStart,
  parseFrequency,
} from "./scoreSchedule";

describe("score schedule", () => {
  it("starts a monthly round on the 1st", () => {
    expect(cycleStart("monthly", new Date("2026-12-20T10:00:00Z"))).toBe(
      "2026-12-01",
    );
    expect(nextCycleStart("monthly", new Date("2026-12-20T10:00:00Z"))).toBe(
      "2027-01-01",
    );
  });
  it("starts a weekly round on Monday, including from a Sunday", () => {
    expect(cycleStart("weekly", new Date("2026-12-20T10:00:00Z"))).toBe(
      "2026-12-14",
    );
    expect(cycleStart("weekly", new Date("2026-12-21T00:30:00Z"))).toBe(
      "2026-12-21",
    );
    expect(nextCycleStart("weekly", new Date("2026-12-20T10:00:00Z"))).toBe(
      "2026-12-21",
    );
  });
  it("has no round when off, and a new key when the frequency changes", () => {
    const now = new Date("2026-12-01T01:00:00Z");
    expect(cycleKey("off", now)).toBeNull();
    expect(nextCycleStart("off", now)).toBeNull();
    expect(cycleKey("monthly", now)).not.toBe(cycleKey("weekly", now));
  });
  it("falls back to monthly for an unknown value", () => {
    expect(parseFrequency("daily")).toBe("monthly");
    expect(parseFrequency("weekly")).toBe("weekly");
    expect(parseFrequency(null)).toBe("monthly");
  });
});
