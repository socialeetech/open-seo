import { describe, expect, it } from "vitest";
import { isOtherBusiness } from "./match";

const maps = (cid: string) => `https://maps.google.com/maps?cid=${cid}`;

describe("isOtherBusiness", () => {
  it("catches a profile that belongs to someone else", () => {
    expect(
      isOtherBusiness(
        { cid: null, placeId: "school" },
        { placeId: "visa-agent", mapsUrl: null },
      ),
    ).toBe(true);
  });

  it("trusts the cid when Google has replaced the place id", () => {
    expect(
      isOtherBusiness(
        { cid: "1", placeId: "old" },
        { placeId: "new", mapsUrl: maps("1") },
      ),
    ).toBe(false);
  });

  it("lets a profile through when there is nothing to compare", () => {
    expect(
      isOtherBusiness(
        { cid: "1", placeId: null },
        { placeId: "new", mapsUrl: null },
      ),
    ).toBe(false);
  });
});
