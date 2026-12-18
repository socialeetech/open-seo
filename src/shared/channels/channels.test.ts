import { describe, expect, it } from "vitest";
import {
  changeOf,
  isMonth,
  nextSteps,
  previousMonth,
  type Entry,
  type Profile,
} from "./channels";

const entry = (
  channel: Entry["channel"],
  month: string,
  over: Partial<Entry> = {},
): Entry => ({
  channel,
  month,
  views: null,
  clicks: null,
  items: null,
  issues: null,
  ...over,
});
const live = (channel: Profile["channel"]): Profile => ({
  channel,
  status: "live",
  account: null,
  note: null,
});

describe("channels", () => {
  it("steps back a month, across a year end", () => {
    expect(previousMonth("2026-12")).toBe("2026-11");
    expect(previousMonth("2027-01")).toBe("2026-12");
    expect(isMonth("2026-13")).toBe(false);
    expect(isMonth("2026-04")).toBe(true);
  });

  it("works out the change in clicks from last month", () => {
    const entries = [
      entry("youtube", "2026-10", { clicks: 200 }),
      entry("youtube", "2026-11", { clicks: 150 }),
    ];
    expect(changeOf(entries, "youtube", "clicks", "2026-11")?.pct).toBe(-25);
    expect(changeOf(entries, "youtube", "clicks", "2026-10")).toBeNull();
  });

  it("tells a client with nothing set up to start with Google Merchant Center", () => {
    const steps = nextSteps({ profiles: [], entries: [], month: "2026-12" });
    expect(steps[0]?.channel).toBe("google_merchant");
    expect(steps[0]?.title).toContain("Set up");
  });

  it("skips channels marked not for this client", () => {
    const steps = nextSteps({
      profiles: [
        {
          channel: "pinterest",
          status: "not_needed",
          account: null,
          note: null,
        },
      ],
      entries: [],
      month: "2026-12",
    });
    expect(steps.some((s) => s.channel === "pinterest")).toBe(false);
  });

  it("asks for numbers when a live channel has none for last month", () => {
    const steps = nextSteps({
      profiles: [live("youtube")],
      entries: [entry("youtube", "2026-08", { clicks: 5 })],
      month: "2026-12",
    });
    expect(steps.find((s) => s.key === "youtube:numbers")).toBeDefined();
  });

  it("flags products with issues, a sharp fall, and a thin Bing feed", () => {
    const steps = nextSteps({
      profiles: [live("google_merchant"), live("bing_merchant")],
      entries: [
        entry("google_merchant", "2026-10", { clicks: 400, items: 300 }),
        entry("google_merchant", "2026-11", {
          clicks: 200,
          items: 300,
          issues: 12,
          views: 50000,
        }),
        entry("bing_merchant", "2026-11", { items: 40, clicks: 3 }),
      ],
      month: "2026-12",
    });
    const keys = steps.map((s) => s.key);
    expect(keys).toContain("google_merchant:issues");
    expect(keys).toContain("google_merchant:drop");
    expect(keys).toContain("google_merchant:ctr");
    expect(keys).toContain("bing_merchant:fewer");
  });
});
