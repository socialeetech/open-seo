import { describe, expect, it } from "vitest";
import { classifyKeyEventActivity } from "./keyEventActivity";

describe("classifyKeyEventActivity", () => {
  it("calls zero events with real traffic and no history silent", () => {
    expect(
      classifyKeyEventActivity(
        { sessions: 900, keyEvents: 0 },
        { sessions: 800, keyEvents: 0 },
      ),
    ).toBe("silent");
  });

  it("calls zero events after a window that had events stopped", () => {
    expect(
      classifyKeyEventActivity(
        { sessions: 900, keyEvents: 0 },
        { sessions: 800, keyEvents: 12 },
      ),
    ).toBe("stopped");
  });

  it("flags an 80% fall only when the earlier window was big enough to mean something", () => {
    expect(
      classifyKeyEventActivity(
        { sessions: 900, keyEvents: 2 },
        { sessions: 800, keyEvents: 30 },
      ),
    ).toBe("dropped");
    expect(
      classifyKeyEventActivity(
        { sessions: 900, keyEvents: 1 },
        { sessions: 800, keyEvents: 5 },
      ),
    ).toBe("ok");
  });

  it("refuses to judge a quiet property", () => {
    expect(
      classifyKeyEventActivity(
        { sessions: 40, keyEvents: 0 },
        { sessions: 40, keyEvents: 9 },
      ),
    ).toBe("low_traffic");
  });
});
