import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMerchantClient, MerchantApiError } from "./merchantClient";

const mocks = vi.hoisted(() => ({
  getAccessToken: vi.fn(),
  fetch: vi.fn<typeof fetch>(),
}));

vi.mock("@/server/features/google/googleOAuth", () => ({
  getGoogleAccessToken: mocks.getAccessToken,
}));

const client = () =>
  createMerchantClient({ userId: "u1", googleAccountId: "g1" });

describe("merchantClient", () => {
  beforeEach(() => {
    mocks.getAccessToken.mockResolvedValue("tok");
    vi.stubGlobal("fetch", mocks.fetch);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    mocks.fetch.mockReset();
  });

  it("sorts products into approved, pending and disapproved and counts issues", async () => {
    mocks.fetch.mockResolvedValueOnce(
      Response.json({
        products: [
          {
            productStatus: {
              destinationStatuses: [{ approvedCountries: ["IN"] }],
            },
          },
          {
            productStatus: {
              destinationStatuses: [{ disapprovedCountries: ["IN"] }],
              itemLevelIssues: [{ code: "missing_gtin" }],
            },
          },
          { productStatus: { destinationStatuses: [{}] } },
          {},
        ],
      }),
    );
    expect(await client().getProductCounts("123456")).toEqual({
      total: 4,
      approved: 1,
      pending: 2,
      disapproved: 1,
      withIssues: 1,
      capped: false,
    });
  });

  it("adds daily clicks and impressions into months", async () => {
    mocks.fetch.mockResolvedValueOnce(
      Response.json({
        results: [
          {
            productPerformanceView: {
              date: { year: 2026, month: 11, day: 30 },
              clicks: "5",
              impressions: "100",
            },
          },
          {
            productPerformanceView: {
              date: { year: 2026, month: 12, day: 1 },
              clicks: "7",
              impressions: "40",
            },
          },
          {
            productPerformanceView: {
              date: { year: 2026, month: 12, day: 2 },
              clicks: "3",
              impressions: "60",
            },
          },
        ],
      }),
    );
    expect(
      await client().getMonthlyPerformance(
        "123456",
        "2026-11-01",
        "2026-12-02",
      ),
    ).toEqual([
      { month: "2026-11", clicks: 5, impressions: 100 },
      { month: "2026-12", clicks: 10, impressions: 100 },
    ]);
  });

  it("passes on what Google said when it refuses", async () => {
    mocks.fetch.mockResolvedValueOnce(
      Response.json(
        { error: { message: "Merchant API has not been used in project 1." } },
        { status: 403 },
      ),
    );
    await expect(client().getAccount("123456")).rejects.toMatchObject({
      name: "MerchantApiError",
      status: 403,
      message: "Merchant API has not been used in project 1.",
    });
    expect(MerchantApiError).toBeDefined();
  });
});
