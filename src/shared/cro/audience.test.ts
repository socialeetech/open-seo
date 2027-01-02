import { describe, expect, it } from "vitest";
import { pickAudience, type VisitRow } from "./audience";
import { isMislabelledAd, sourceName } from "./sources";

const visits = (
  country: string,
  sessions: number,
  stayed: number,
  sourceMedium = "(direct) / (none)",
): VisitRow => ({
  country,
  sourceMedium,
  sessions,
  engaged: sessions * stayed,
});

describe("pickAudience", () => {
  // A bot wave: three big countries nobody stays from, and the same bots in
  // small numbers from everywhere.
  const wave = [
    visits("Singapore", 80000, 0.03),
    visits("China", 10000, 0.05),
    visits("United States", 8000, 0.06),
    visits("India", 1000, 0.55),
    visits("Vietnam", 60, 0.15),
    ...["Chile", "Peru", "Ghana"].map((c) => visits(c, 20, 0.2)),
    visits("India", 40, 0.9, "admin.shopify.com / referral"),
  ];

  it("keeps the people and leaves out the wave and the team", () => {
    const a = pickAudience(wave, "people");
    expect(a).toMatchObject({ home: "India", kept: 1000, team: 40 });
    expect(a.keep).toEqual(["India"]);
  });

  it("keeps every country when there is no wave", () => {
    const calm = [visits("India", 1000, 0.6), visits("Nepal", 50, 0.2)];
    expect(pickAudience(calm, "people").keep).toBeNull();
  });

  it("shows one country, or everything, when asked", () => {
    expect(pickAudience(wave, "China").kept).toBe(10000);
    expect(pickAudience(wave, "all").kept).toBe(99160);
  });
});

describe("sourceName", () => {
  it("sees an ad behind a homemade utm_medium", () => {
    expect(sourceName("ig / metaads")).toBe("Meta ads");
    expect(isMislabelledAd("ig / metaads")).toBe(true);
    expect(sourceName("ig / Instagram_Reels")).toBe("Meta ads");
    expect(isMislabelledAd("facebook / paid_social")).toBe(false);
    expect(sourceName("ig / social")).toBe("Social");
  });
});
