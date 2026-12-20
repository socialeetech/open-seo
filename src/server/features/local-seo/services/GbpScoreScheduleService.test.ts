import { beforeEach, describe, expect, it, vi } from "vitest";

const saved: unknown[] = [];
const scored: string[] = [];
let row: Record<string, unknown> | null = null;

vi.mock(
  "@/server/features/local-seo/repositories/GbpScoreScheduleRepository",
  () => ({
    GbpScoreScheduleRepository: {
      get: async () => row,
      listAll: async () => (row ? [row] : []),
      save: async (r: unknown) => {
        saved.push(r);
      },
    },
  }),
);
vi.mock("@/server/features/local-seo/repositories/GbpRepository", () => ({
  GbpRepository: { listLinkedProjectIds: async () => [] },
}));
vi.mock(
  "@/server/features/local-seo/repositories/GbpExtraLocationRepository",
  () => ({
    GbpExtraLocationRepository: { listProjectIds: async () => ["p1"] },
  }),
);
vi.mock("@/server/features/local-seo/services/GbpScorecardService", () => ({
  GbpScorecardService: {
    locationNames: async () => [
      "locations/1",
      "locations/2",
      "locations/3",
      "locations/4",
    ],
    getScorecard: async (_p: string, name: string) => {
      if (name === "locations/2") throw new Error("Google said no");
      scored.push(name);
    },
  },
}));

import { cycleKey } from "@/shared/gbp/scoreSchedule";
import { GbpScoreScheduleService } from "./GbpScoreScheduleService";

describe("GbpScoreScheduleService.runDue", () => {
  beforeEach(() => {
    saved.length = 0;
    scored.length = 0;
    row = null;
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("starts a round for a project with no setting (monthly) and reads a few", async () => {
    await GbpScoreScheduleService.runDue();
    expect(scored).toEqual(["locations/1", "locations/3"]);
    expect(saved[0]).toMatchObject({
      frequency: "monthly",
      cursor: 3,
      done: false,
    });
  });

  it("carries on from the cursor and finishes the round", async () => {
    row = {
      projectId: "p1",
      frequency: "monthly",
      cycleKey: cycleKey("monthly", new Date()),
      cursor: 3,
      done: false,
    };
    await GbpScoreScheduleService.runDue();
    expect(scored).toEqual(["locations/4"]);
    expect(saved[0]).toMatchObject({ cursor: 4, done: true });
  });

  it("does nothing when the round is done or scoring is off", async () => {
    row = {
      projectId: "p1",
      frequency: "monthly",
      cycleKey: cycleKey("monthly", new Date()),
      cursor: 4,
      done: true,
    };
    await GbpScoreScheduleService.runDue();
    row = {
      projectId: "p1",
      frequency: "off",
      cycleKey: null,
      cursor: 0,
      done: false,
    };
    await GbpScoreScheduleService.runDue();
    expect(scored).toEqual([]);
    expect(saved).toEqual([]);
  });
});
