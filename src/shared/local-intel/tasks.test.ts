import { describe, expect, it } from "vitest";
import { buildLeague, sectorLeaders } from "./competitors";
import { diagnose } from "./diagnose";
import { dataFrom, scanWith, tracker } from "./fixtures";
import { localBaseline, localImpact } from "./impact";
import { generateLocalTasks } from "./tasks";
import { localKey, trackerOfKey } from "./taskKit";
import { checkTrend } from "./visibility";

const scope = { trackerId: "t1", label: null, website: "https://example.com" };
const ALL1 = [1, 1, 1, 1, 1, 1, 1, 1, 1];
const SPOT = [null, null, null, null, 5, null, null, null, null];

const finding = (id: string, severity: "high" | "low") => ({
  id,
  severity,
  basis: "google" as const,
  keyword: null,
  title: `Fix ${id}`,
  evidence: "Because.",
  steps: ["Do it"],
});

function run(
  data: ReturnType<typeof dataFrom>,
  over: Partial<Parameters<typeof generateLocalTasks>[0]> = {},
) {
  return generateLocalTasks({
    scope,
    diagnoses: diagnose(tracker, data),
    league: buildLeague(tracker, data),
    sectors: sectorLeaders(tracker, data),
    siteFindings: null,
    gbpFindings: null,
    extra: [],
    extraSources: [],
    ...over,
  });
}

describe("generateLocalTasks", () => {
  it("makes a relevance task when we're missing at the centre", () => {
    const out = run(
      dataFrom(
        scanWith({
          ranks: { own: [4, 5, 6, 7, null, 8, 9, 10, 11], rival: ALL1 },
        }),
      ),
    );
    const task = out.drafts.find((d) => d.type === "local-relevance");
    expect(task?.key).toBe("local:t1:relevance:ivf");
    expect(task?.category).toBe("local");
    expect(task?.title).toMatch(/ivf/);
    expect(task?.steps.join(" ")).toMatch(/business name/);
  });

  it("makes nothing for a healthy location", () => {
    const out = run(
      dataFrom(
        scanWith({
          ranks: { own: ALL1, rival: [2, 2, 2, 2, 2, 2, 2, 2, 2] },
          businesses: {
            own: { reviews: 300, rating: 4.8 },
            rival: { reviews: 250, rating: 4.5 },
          },
        }),
      ),
    );
    expect(out.drafts).toEqual([]);
    expect(out.completeSources).toContain("local");
  });

  it("flags a weak side of the map and names who holds it", () => {
    const out = run(
      dataFrom(
        scanWith({ ranks: { own: SPOT, rival: [1, 1, 1, 2, 2, 2, 1, 1, 1] } }),
      ),
    );
    const sides = out.drafts.find((d) => d.type === "local-sectors");
    expect(sides?.evidence.join(" ")).toMatch(/rival/);
  });

  it("flags a fall in score between two checks", () => {
    const before = scanWith({
      id: "a",
      checkId: "c0",
      at: "2026-11-01T00:00:00Z",
      ranks: { own: ALL1 },
    });
    const now = scanWith({ id: "b", checkId: "c1", ranks: { own: SPOT } });
    const out = run(dataFrom(before, now));
    expect(out.drafts.some((d) => d.type === "local-drop")).toBe(true);
  });

  it("flags a rival that is collecting reviews much faster", () => {
    const data = dataFrom(
      scanWith({
        ranks: { own: SPOT, rival: ALL1 },
        businesses: { own: { reviews: 52 }, rival: { reviews: 160 } },
      }),
    );
    data.earlier = [
      {
        scanId: "old",
        keyword: "ivf",
        at: "2026-11-01T00:00:00Z",
        businesses: [
          {
            key: "own",
            title: "own",
            cid: "own-cid",
            placeId: null,
            address: null,
            rating: 4,
            reviews: 50,
          },
          {
            key: "rival",
            title: "rival",
            cid: null,
            placeId: null,
            address: null,
            rating: 4,
            reviews: 100,
          },
        ],
      },
    ];
    const out = run(data);
    expect(
      out.drafts.find((d) => d.type === "local-review-pace")?.title,
    ).toMatch(/rival/);
  });

  it("turns profile and website findings into tasks with their own source", () => {
    const out = run(dataFrom(scanWith({ ranks: { own: ALL1 } })), {
      gbpFindings: [finding("desc", "high")],
      siteFindings: [finding("nap", "low")],
    });
    const gbp = out.drafts.find((d) => d.source === "gbp");
    const web = out.drafts.find((d) => d.source === "web");
    expect(gbp?.priority).toBe(80);
    expect(web?.priority).toBe(30);
    expect(web?.url).toBe("https://example.com");
    expect(new Set(out.completeSources)).toEqual(
      new Set(["gbp", "local", "web"]),
    );
  });

  it("only claims the sources it actually read", () => {
    const out = run(dataFrom(scanWith({ ranks: { own: ALL1 } })), {
      gbpFindings: null,
      siteFindings: null,
    });
    expect(out.completeSources).toEqual(["local"]);
  });

  it("claims no sources when there are no scans", () => {
    const out = generateLocalTasks({
      scope,
      diagnoses: [],
      league: null,
      sectors: [],
      siteFindings: null,
      gbpFindings: null,
      extra: [],
      extraSources: [],
    });
    expect(out.completeSources).toEqual([]);
    expect(out.drafts).toEqual([]);
  });

  it("prefixes titles with the location when asked", () => {
    const out = run(dataFrom(scanWith({ ranks: { own: SPOT, rival: ALL1 } })), {
      scope: { ...scope, label: "Baroda" },
    });
    expect(out.drafts.every((d) => d.title.startsWith("Baroda: "))).toBe(true);
  });

  it("lists every key it made as detected and sorts by priority", () => {
    const out = run(
      dataFrom(
        scanWith({
          ranks: { own: [4, 5, 6, 7, null, 8, 9, 10, 11], rival: ALL1 },
        }),
      ),
    );
    expect(out.detectedKeys).toEqual(out.drafts.map((d) => d.key));
    const priorities = out.drafts.map((d) => d.priority);
    for (let i = 1; i < priorities.length; i++) {
      expect(priorities[i - 1]).toBeGreaterThanOrEqual(priorities[i] ?? 0);
    }
  });
});

describe("task keys", () => {
  it("round-trips the tracker id", () => {
    expect(trackerOfKey(localKey(scope, "relevance", "ivf"))).toBe("t1");
    expect(trackerOfKey("page:/about")).toBeNull();
  });
});

describe("local impact", () => {
  const before = scanWith({
    id: "a",
    checkId: "c0",
    at: "2026-11-01T00:00:00Z",
    ranks: { own: SPOT },
  });
  const after = scanWith({
    id: "b",
    checkId: "c1",
    at: "2026-12-10T00:00:00Z",
    ranks: { own: ALL1 },
  });
  const baselineOf = () => {
    const data = dataFrom(before);
    return localBaseline({
      trackerId: "t1",
      keyword: "ivf",
      diagnoses: diagnose(tracker, data),
      trend: checkTrend(data.scans, 3),
    });
  };

  it("takes a baseline from the keyword's latest scan", () => {
    expect(baselineOf()).toMatchObject({
      trackerId: "t1",
      keyword: "ivf",
      at: "2026-11-01T00:00:00Z",
    });
  });

  it("waits two weeks before judging", () => {
    const baseline = baselineOf();
    if (!baseline) throw new Error("no baseline");
    const data = dataFrom(before, after);
    const out = localImpact({
      baseline,
      doneAt: "2026-12-05T00:00:00Z",
      diagnoses: diagnose(tracker, data),
      trend: checkTrend(data.scans, 3),
      now: new Date("2026-12-13T00:00:00Z"),
    });
    expect(out).toEqual({ ready: false, reason: "wait", daysLeft: 6 });
  });

  it("asks for a new check when none came after the task", () => {
    const baseline = baselineOf();
    if (!baseline) throw new Error("no baseline");
    const data = dataFrom(before);
    const out = localImpact({
      baseline,
      doneAt: "2026-11-02T00:00:00Z",
      diagnoses: diagnose(tracker, data),
      trend: checkTrend(data.scans, 3),
      now: new Date("2026-12-13T00:00:00Z"),
    });
    expect(out).toEqual({ ready: false, reason: "scan" });
  });

  it("reports the movement once both conditions hold", () => {
    const baseline = baselineOf();
    if (!baseline) throw new Error("no baseline");
    const data = dataFrom(before, after);
    const out = localImpact({
      baseline,
      doneAt: "2026-11-02T00:00:00Z",
      diagnoses: diagnose(tracker, data),
      trend: checkTrend(data.scans, 3),
      now: new Date("2026-12-13T00:00:00Z"),
    });
    expect(out.ready).toBe(true);
    if (out.ready) {
      expect(out.verdict).toBe("up");
      expect(out.scoreChange).toBeGreaterThan(50);
    }
  });
});
