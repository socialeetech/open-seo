import { describe, expect, it } from "vitest";
import { parseBmcAddress } from "./bmc";

describe("parseBmcAddress", () => {
  it("reads store, customer and account from a Merchant Center page address", () => {
    const parsed = parseBmcAddress(
      "https://ui.ads.microsoft.com/campaign/vnext/merchantcenter/overview?ccuisrc=4&uid=181240855&cid=255244792&aid=188548682&storeId=50192109",
    );
    expect(parsed).toMatchObject({
      storeId: "50192109",
      customerId: "255244792",
      accountId: "188548682",
    });
  });

  it("accepts a bare store number and rejects junk", () => {
    expect(parseBmcAddress("50192109")?.storeId).toBe("50192109");
    expect(parseBmcAddress("hello")).toBeNull();
  });
});
