import { describe, expect, it } from "vitest";
import { assembleIntel, pickScans } from "./assemble";
import { tracker } from "./fixtures";

const business = (
  id: string,
  scanId: string,
  identity: string,
  reviews: number,
) => ({
  id,
  scanId,
  identity,
  title: identity,
  cid: null,
  placeId: null,
  address: null,
  rating: 4.5,
  reviews,
});

describe("pickScans", () => {
  it("keeps the newest few per keyword and the oldest one for review growth", () => {
    const scans = [
      { id: "a3", keyword: "a" },
      { id: "b2", keyword: "b" },
      { id: "a2", keyword: "a" },
      { id: "a1", keyword: "a" },
      { id: "b1", keyword: "b" },
    ];
    const out = pickScans(scans, 2);
    expect(out.keep).toEqual(["a3", "a2", "b2", "b1"]);
    expect(out.latest).toEqual(["a3", "b2"]);
    expect(out.earlier).toEqual(["a1", "b1"]);
  });

  it("needs no earlier scan when there's only one", () => {
    expect(pickScans([{ id: "x", keyword: "k" }], 3).earlier).toEqual([]);
  });
});

describe("assembleIntel", () => {
  it("matches each cell to its business and uses the stable identity as the key", () => {
    const data = assembleIntel({
      tracker,
      scans: [
        { id: "s2", checkId: "c2", keyword: "ivf", at: "2026-12-01T00:00:00Z" },
        { id: "s1", checkId: "c1", keyword: "ivf", at: "2026-11-01T00:00:00Z" },
      ],
      points: [
        {
          scanId: "s2",
          id: "p0",
          row: 0,
          col: 0,
          status: "completed",
          rank: 2,
        },
      ],
      latestIds: ["s2"],
      earlierIds: ["s1"],
      businesses: [
        business("b2a", "s2", "acme", 120),
        business("b2b", "s2", "rival", 300),
        business("b1a", "s1", "acme", 100),
      ],
      cells: [
        { scanId: "s2", pointId: "p0", businessId: "b2b", rank: 1 },
        { scanId: "s2", pointId: "p0", businessId: "b2a", rank: 2 },
        { scanId: "s2", pointId: "p0", businessId: "ghost", rank: 3 },
      ],
    });
    expect(data.latest[0]?.businesses.map((b) => b.key)).toEqual([
      "acme",
      "rival",
    ]);
    expect(data.latest[0]?.cells).toEqual([
      ["p0", 1, 1],
      ["p0", 0, 2],
    ]);
    expect(data.earlier[0]?.businesses[0]).toMatchObject({
      key: "acme",
      reviews: 100,
    });
    expect(data.scans[0]?.points).toHaveLength(1);
  });
});
