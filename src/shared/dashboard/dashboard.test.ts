import { describe, expect, it } from "vitest";
import { buildAttention } from "./attention";
import { consolidate, sharesOf } from "./consolidate";
import {
  countRow,
  positionRow,
  scoreOf,
  sparkValues,
  type MonthlyRow,
} from "./monthly";
import { compareRows, strikingDistance, type TrendRow } from "./trends";

const row = (
  key: string,
  clicks: number,
  impressions: number,
  position = 5,
): TrendRow => ({
  key,
  clicks,
  impressions,
  position,
});

describe("compareRows", () => {
  it("sorts searches into new, rising, falling and stopped", () => {
    const previous = [
      row("steady", 10, 200),
      row("rises", 4, 100),
      row("drops", 20, 400),
      row("gone", 8, 150),
    ];
    const current = [
      row("steady", 11, 210),
      row("rises", 12, 300),
      row("drops", 6, 380),
      row("fresh", 1, 90),
      row("tiny", 0, 5),
    ];
    const out = compareRows(current, previous);
    expect(out.new.map((t) => t.key)).toEqual(["fresh"]);
    expect(out.rising.map((t) => t.key)).toEqual(["rises"]);
    expect(out.falling.map((t) => t.key)).toEqual(["drops"]);
    expect(out.lost.map((t) => t.key)).toEqual(["gone"]);
  });

  it("ignores noise below the thresholds", () => {
    const out = compareRows([row("a", 1, 10)], [row("a", 1, 8)]);
    expect(out.new).toHaveLength(0);
    expect(out.rising).toHaveLength(0);
  });

  it("orders the biggest movers first and respects the limit", () => {
    const current = Array.from({ length: 12 }, (_, i) =>
      row(`q${i}`, 0, 100 + i),
    );
    const out = compareRows(current, [], { limit: 5 });
    expect(out.new).toHaveLength(5);
    expect(out.new[0]?.key).toBe("q11");
  });
});

describe("strikingDistance", () => {
  it("returns visible searches just off page one, busiest first", () => {
    const out = strikingDistance([
      row("on page one", 50, 900, 3),
      row("close", 2, 600, 11),
      row("closer", 1, 800, 8.5),
      row("far", 0, 900, 40),
      row("too quiet", 0, 20, 12),
    ]);
    expect(out.map((r) => r.key)).toEqual(["closer", "close"]);
  });
});

const days = (month: string, per: number, count: number) =>
  Array.from({ length: count }, (_, i) => ({
    date: `${month}-${String(i + 1).padStart(2, "0")}`,
    value: per,
  }));

const meta = {
  id: "x",
  label: "Clicks",
  group: "search" as const,
  source: "t",
  family: "search-clicks",
};

describe("monthly rows", () => {
  it("judges a running month on its pace", () => {
    const points = [
      ...days("2026-10", 10, 31),
      ...days("2026-11", 10, 30),
      ...days("2026-12", 10, 15),
    ];
    const built = countRow(meta, points, "2026-12-16");
    expect(built).not.toBeNull();
    if (!built) return;
    const score = scoreOf(built);
    // Fifteen days at 10 a day is on pace for 310, against 300 last month:
    // read as a small rise, not as half a month's drop.
    expect(score.latest).toBe(310);
    expect(score.change).toBe(3.3);
    expect(score.direction).toBe("up");
  });

  it("reads a lower position as an improvement", () => {
    const daily = (month: string, position: number) =>
      days(month, 0, 10).map((d) => ({
        date: d.date,
        impressions: 100,
        position,
      }));
    const built = positionRow(
      { ...meta, id: "p", label: "Average position" },
      [...daily("2026-11", 9), ...daily("2026-12", 7)],
      "2026-12-12",
    );
    expect(built).not.toBeNull();
    if (!built) return;
    const score = scoreOf(built);
    expect(score.change).toBe(-2);
    expect(score.good).toBe(true);
  });

  it("has no change when last month had nothing", () => {
    const built = countRow(meta, days("2026-12", 5, 10), "2026-12-11");
    if (!built) throw new Error("row missing");
    expect(scoreOf(built).change).toBeNull();
    expect(sparkValues(built)).toHaveLength(4);
  });
});

describe("buildAttention", () => {
  const dropping: MonthlyRow | null = countRow(
    { ...meta, id: "gsc-all-clicks" },
    [...days("2026-11", 100, 30), ...days("2026-12", 40, 30)],
    "2026-12-31",
  );

  it("puts bad news before good and names what moved", () => {
    const items = buildAttention({
      rows: dropping ? [dropping] : [],
      queryTrends: {
        new: [
          {
            key: "d2c agency",
            kind: "new",
            clicks: 0,
            prevClicks: 0,
            impressions: 90,
            prevImpressions: 0,
            position: 12,
            prevPosition: null,
          },
        ],
        rising: [],
        falling: [],
        lost: [],
      },
      tasks: { open: 9, high: 2, doneThisMonth: 3 },
      experiments: {
        ready: [
          { code: "E1", kind: "ship", tone: "good", headline: "Ship it" },
        ],
        running: 1,
      },
      targets: { behind: ["Organic clicks"], reached: [] },
      missing: ["Google Analytics"],
      reconnect: ["Search Console"],
    });
    expect(items[0]?.level).toBe("bad");
    expect(items[0]?.title).toBe("Reconnect Search Console");
    expect(items[1]?.title).toContain("Clicks down");
    const levels = items.map((i) => i.level);
    expect(levels.indexOf("good")).toBeGreaterThan(levels.lastIndexOf("bad"));
    expect(items.some((i) => i.id === "missing")).toBe(true);
    expect(items.some((i) => i.id === "exp-E1")).toBe(true);
  });

  it("stays quiet when nothing moved", () => {
    expect(
      buildAttention({
        rows: [],
        queryTrends: null,
        tasks: { open: 3, high: 0, doneThisMonth: 1 },
        experiments: null,
        targets: null,
        missing: [],
        reconnect: [],
      }),
    ).toEqual([]);
  });
});

describe("consolidate", () => {
  const rowOf = (id: string, per: number, family = "search-clicks") =>
    countRow(
      { ...meta, id, family, source: id },
      [...days("2026-11", per, 30), ...days("2026-12", per, 10)],
      "2026-12-11",
    );

  it("adds rows of one family and keeps the parts", () => {
    const a = rowOf("site", 10);
    const b = rowOf("bing", 2);
    const c = rowOf("visits", 50, "visits");
    if (!a || !b || !c) throw new Error("rows missing");
    const out = consolidate([a, b, c]);
    const clicks = out.find((r) => r.family === "search-clicks");
    expect(clicks?.members).toHaveLength(2);
    expect(clicks?.months[2]?.value).toBe(360);
    expect(clicks?.label).toBe("Search clicks");
    const shares = clicks ? sharesOf(clicks) : [];
    expect(shares.map((s) => s.share)).toEqual([83.3, 16.7]);
    expect(out.map((r) => r.family)).toEqual(["search-clicks", "visits"]);
  });

  it("adds up pace for the month in progress", () => {
    const a = rowOf("site", 10);
    const b = rowOf("bing", 2);
    if (!a || !b) throw new Error("rows missing");
    const [clicks] = consolidate([a, b]);
    const last = clicks?.months[clicks.months.length - 1];
    expect(last?.pace).toBe(372);
  });

  it("shows the first member of an average instead of adding", () => {
    const daily = (per: number) =>
      days("2026-12", 0, 10).map((d) => ({
        date: d.date,
        impressions: 100,
        position: per,
      }));
    const a = positionRow(
      { ...meta, id: "a", family: "position", label: "Average position" },
      daily(4),
      "2026-12-11",
    );
    const b = positionRow(
      { ...meta, id: "b", family: "position", label: "Average position" },
      daily(30),
      "2026-12-11",
    );
    if (!a || !b) throw new Error("rows missing");
    const [first] = consolidate([a, b]);
    expect(first?.months[first.months.length - 1]?.value).toBe(4);
  });
});
