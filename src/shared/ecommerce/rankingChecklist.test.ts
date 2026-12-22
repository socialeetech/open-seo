import { describe, expect, it } from "vitest";
import type { Entry, Profile } from "@/shared/channels/channels";
import { checklistStates } from "./rankingChecklist";

const live = (channel: Profile["channel"]): Profile => ({
  channel,
  status: "live",
  account: null,
  note: null,
});
const entry = (channel: Entry["channel"], over: Partial<Entry>): Entry => ({
  channel,
  month: "2026-11",
  views: null,
  clicks: null,
  items: null,
  issues: null,
  ...over,
});

describe("checklistStates", () => {
  it("marks feed lines from the numbers and leaves the rest to check", () => {
    const states = checklistStates({
      month: "2026-12",
      profiles: [live("google_merchant"), live("bing_merchant")],
      entries: [
        entry("google_merchant", { items: 2600, issues: 12 }),
        entry("bing_merchant", { items: 400, issues: 0 }),
      ],
    });
    expect(states["gmc-live"]).toBe("done");
    expect(states["gmc-issues"]).toBe("todo");
    // Bing has under half of Google's products, so the catalog isn't done.
    expect(states["bing-live"]).toBe("todo");
    expect(states["bing-pending"]).toBe("done");
    expect(states["feed-titles"]).toBe("check");
  });
});
