import { describe, expect, it } from "vitest";
import { conversionOpportunities } from "./opportunities";
import { suggestControls } from "./controls";
import { ledgerEntry } from "./ledger";
import { halves, measure, type DayNumbers } from "./readout";
import {
  didLift,
  dispersion,
  normalCdf,
  prePostLift,
  sessionsNeeded,
  smallestDetectable,
} from "./stats";
import { decide, type VerdictInput } from "./verdict";
import { addDays, afterRange, baselineRange, placeboPairs } from "./windows";

const START = "2026-11-01";

function series(
  from: string,
  days: number,
  perDay: { sessions: number; keyEvents: number; engaged?: number },
  wobble = 0,
): DayNumbers[] {
  return Array.from({ length: days }, (_, i) => {
    const w = wobble ? ((i * 7) % 5) - 2 : 0;
    const sessions = perDay.sessions + w * wobble;
    return {
      day: addDays(from, i),
      clicks: 10,
      impressions: 200,
      positionWeight: 200 * 8,
      sessions,
      engaged: perDay.engaged ?? Math.round(sessions * 0.5),
      keyEvents: perDay.keyEvents,
      seconds: sessions * 30,
    };
  });
}

const mk = (page: string, sessions: number, keyEvents: number) => ({
  page,
  sessions,
  engaged: Math.round(sessions * 0.3),
  keyEvents,
  seconds: sessions * 10,
  impressions: 0,
  clicks: 0,
  position: null,
});

describe("stats", () => {
  it("normal CDF", () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 5);
    expect(normalCdf(1.96)).toBeCloseTo(0.975, 3);
    expect(normalCdf(-1.96)).toBeCloseTo(0.025, 3);
  });

  it("pre/post lift finds a doubling and brackets it", () => {
    const lift = prePostLift({ x: 50, n: 1000 }, { x: 100, n: 1000 }, true);
    expect(lift?.lift).toBeCloseTo(1, 5);
    expect(lift?.low).toBeGreaterThan(0.3);
    expect(lift?.p).toBeLessThan(0.01);
  });

  it("returns null when a window has no events", () => {
    expect(prePostLift({ x: 0, n: 100 }, { x: 5, n: 100 }, true)).toBeNull();
  });

  it("difference in differences removes what the control did", () => {
    const lift = didLift(
      { pre: { x: 50, n: 1000 }, post: { x: 75, n: 1000 } },
      { pre: { x: 50, n: 1000 }, post: { x: 60, n: 1000 } },
      true,
    );
    // test +50%, control +20% => (1.5 / 1.2) - 1 = +25%
    expect(lift?.lift).toBeCloseTo(0.25, 5);
    // four windows of counts make the range wide: a 25% gap is not proof here
    expect(lift?.low).toBeLessThan(0);
  });

  it("dispersion is 1 for steady days and grows for lumpy ones", () => {
    const steady = Array.from({ length: 14 }, () => ({ x: 10, n: 100 }));
    expect(dispersion(steady, true)).toBe(1);
    const lumpy = Array.from({ length: 14 }, (_, i) => ({
      x: i % 2 === 0 ? 2 : 25,
      n: 100,
    }));
    expect(dispersion(lumpy, true)).toBeGreaterThan(3);
  });

  it("sample size and detectable effect are consistent", () => {
    const need = sessionsNeeded({
      rate: 0.05,
      effect: 0.2,
      dispersion: 1,
      arms: 2,
    });
    expect(need).toBeGreaterThan(3000);
    const smallest = smallestDetectable({
      rate: 0.05,
      sessions: need ?? 0,
      dispersion: 1,
      arms: 2,
    });
    expect(smallest).toBeCloseTo(0.2, 1);
    expect(
      sessionsNeeded({ rate: 0, effect: 0.2, dispersion: 1, arms: 2 }),
    ).toBeNull();
  });
});

describe("windows", () => {
  it("baseline is the same length ending the day before", () => {
    expect(baselineRange(START, 28)).toEqual({
      start: "2026-10-04",
      end: "2026-10-31",
    });
  });

  it("after window is cut at the last settled day", () => {
    const part = afterRange({
      startDate: START,
      windowDays: 28,
      lastDataDay: "2026-11-10",
    });
    expect(part?.days).toBe(10);
    expect(part?.complete).toBe(false);
    expect(
      afterRange({
        startDate: START,
        windowDays: 28,
        lastDataDay: "2026-10-30",
      }),
    ).toBeNull();
  });

  it("placebo pairs step back one window at a time", () => {
    const pairs = placeboPairs(START, 14, 2);
    expect(pairs[0]?.after).toEqual({ start: "2026-10-18", end: "2026-10-31" });
    expect(pairs[0]?.before).toEqual({
      start: "2026-10-04",
      end: "2026-10-17",
    });
    expect(pairs[1]?.after).toEqual({ start: "2026-10-04", end: "2026-10-17" });
  });
});

function build(opts: {
  testAfter: { sessions: number; keyEvents: number };
  controlAfter?: { sessions: number; keyEvents: number };
  window?: number;
  wobble?: number;
}) {
  const w = opts.window ?? 28;
  const before = baselineRange(START, w);
  const first = addDays(START, -w * 3);
  const test = [
    ...series(first, w * 3, { sessions: 100, keyEvents: 4 }, opts.wobble),
    ...series(START, w, opts.testAfter, opts.wobble),
  ];
  const control = [
    ...series(first, w * 3, { sessions: 100, keyEvents: 4 }, opts.wobble),
    ...series(
      START,
      w,
      opts.controlAfter ?? { sessions: 100, keyEvents: 4 },
      opts.wobble,
    ),
  ];
  const after = { start: START, end: addDays(START, w - 1) };
  return { test, control, before, after, placebos: placeboPairs(START, w, 2) };
}

describe("measure and decide", () => {
  function verdictFor(
    d: ReturnType<typeof build>,
    over: Partial<VerdictInput> = {},
  ) {
    const primary = measure({
      metric: "conversion_rate",
      test: d.test,
      control: d.control,
      before: d.before,
      after: d.after,
      placebos: d.placebos,
    });
    const guard = measure({
      metric: "clicks",
      test: d.test,
      control: d.control,
      before: d.before,
      after: d.after,
      placebos: d.placebos,
    });
    return decide({
      metric: "conversion_rate",
      primary,
      guardrails: [guard],
      windowDays: 28,
      afterDays: 28,
      complete: true,
      targetEffect: 10,
      controlPagesWithData: 5,
      testPagesWithData: 2,
      testPageCount: 2,
      confounds: { pages: 0, siteWide: 0 },
      halves: halves({
        metric: "conversion_rate",
        test: d.test,
        control: d.control,
        before: d.before,
        after: d.after,
      }),
      baselineCovered: true,
      valuePerConversion: 500,
      ...over,
    });
  }

  it("calls a clear, large, controlled lift a win with money attached", () => {
    const d = build({
      testAfter: { sessions: 100, keyEvents: 6 },
      wobble: 1,
    });
    const v = verdictFor(d);
    expect(v.kind).toBe("ship");
    expect(v.money?.perMonth).toBeGreaterThan(0);
    expect(v.confidence).not.toBe("low");
  });

  it("calls a clear drop a rollback", () => {
    const d = build({
      testAfter: { sessions: 100, keyEvents: 2 },
      wobble: 1,
    });
    expect(verdictFor(d).kind).toBe("rollback");
  });

  it("does not call a win when the control moved the same way", () => {
    const d = build({
      testAfter: { sessions: 100, keyEvents: 6 },
      controlAfter: { sessions: 100, keyEvents: 6 },
      wobble: 1,
    });
    expect(["no_effect", "extend"]).toContain(verdictFor(d).kind);
  });

  it("holds back a good result while the window is still open", () => {
    const d = build({ testAfter: { sessions: 100, keyEvents: 6 }, wobble: 1 });
    const v = verdictFor(d, { complete: false, afterDays: 20 });
    expect(v.kind).toBe("keep_running");
  });

  it("says too early under a week and unreliable without history", () => {
    const d = build({ testAfter: { sessions: 100, keyEvents: 6 } });
    expect(verdictFor(d, { afterDays: 3 }).kind).toBe("too_early");
    expect(verdictFor(d, { baselineCovered: false }).kind).toBe("unreliable");
  });

  it("blocks a win when search clicks fell", () => {
    const d = build({ testAfter: { sessions: 100, keyEvents: 6 }, wobble: 1 });
    d.test = d.test.map((row) =>
      row.day >= START ? { ...row, clicks: 5 } : row,
    );
    expect(verdictFor(d).kind).toBe("guardrail");
  });

  it("asks for more days when traffic is too thin to see the target", () => {
    const d = build({ testAfter: { sessions: 8, keyEvents: 1 }, wobble: 0 });
    d.test = d.test.map((row) =>
      row.day < START ? { ...row, sessions: 8, keyEvents: 1, engaged: 4 } : row,
    );
    const v = verdictFor(d, { targetEffect: 20 });
    expect(["extend", "no_effect"]).toContain(v.kind);
    expect(v.power?.sessionsNeeded).toBeGreaterThan(v.power?.sessionsSeen ?? 0);
  });

  it("position reads test minus control and prefers lower", () => {
    const d = build({ testAfter: { sessions: 100, keyEvents: 4 } });
    d.test = d.test.map((row) =>
      row.day >= START ? { ...row, positionWeight: 200 * 5 } : row,
    );
    const effect = measure({
      metric: "position",
      test: d.test,
      control: d.control,
      before: d.before,
      after: d.after,
      placebos: d.placebos,
    });
    expect(effect.positionDelta).toBeCloseTo(-3, 5);
  });
});

describe("controls, opportunities, ledger", () => {
  it("suggests controls near the test size and skips changed pages", () => {
    const pages = [
      { page: "a.com/test", sessions: 100, impressions: 1000 },
      { page: "a.com/near", sessions: 110, impressions: 1000 },
      { page: "a.com/changed", sessions: 100, impressions: 1000 },
      { page: "a.com/huge", sessions: 5000, impressions: 90000 },
      { page: "a.com/tiny", sessions: 5, impressions: 40 },
      { page: "a.com/ok", sessions: 70, impressions: 900 },
    ];
    expect(
      suggestControls({
        testKeys: ["a.com/test"],
        pages,
        changedKeys: new Set(["a.com/changed"]),
      }),
    ).toEqual(["a.com/near", "a.com/ok"]);
  });

  it("ranks conversion opportunities by what the gap is worth", () => {
    const out = conversionOpportunities({
      pages: [
        mk("a/x", 1000, 5),
        mk("a/y", 200, 10),
        mk("a/z", 500, 25),
        mk("a/small", 20, 0),
      ],
      days: 28,
      testedKeys: new Set(["a/y"]),
    });
    expect(out.items.map((o) => o.page)).toEqual(["a/x"]);
    expect(out.items[0]?.extraPerMonth).toBeGreaterThan(0);
    expect(out.items[0]?.reasons.length).toBeGreaterThan(0);
  });

  it("writes a ledger block with the result and the next step", () => {
    const d = build({ testAfter: { sessions: 100, keyEvents: 6 }, wobble: 1 });
    const primary = measure({
      metric: "conversion_rate",
      test: d.test,
      control: d.control,
      before: d.before,
      after: d.after,
      placebos: d.placebos,
    });
    const verdict = decide({
      metric: "conversion_rate",
      primary,
      guardrails: [],
      windowDays: 28,
      afterDays: 28,
      complete: true,
      targetEffect: 10,
      controlPagesWithData: 5,
      testPagesWithData: 1,
      testPageCount: 1,
      confounds: { pages: 0, siteWide: 0 },
      halves: null,
      baselineCovered: true,
      valuePerConversion: null,
    });
    const text = ledgerEntry({
      code: "E4",
      hypothesis: "Shorter form lifts leads",
      change: "Cut the form to 3 fields",
      metricLabel: "Key events per visit",
      decisionRule: "+10% with no click loss",
      startDate: START,
      windowDays: 28,
      testPages: ["a.com/test"],
      controlPages: ["a.com/c1"],
      verdict,
      concludedOn: "2026-12-01",
    });
    expect(text).toContain("### E4");
    expect(text).toContain("Result:");
    expect(text).toContain("Next:");
  });
});
