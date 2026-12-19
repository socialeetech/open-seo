import {
  dispersion,
  didLift,
  prePostLift,
  type Lift,
  type RatePair,
} from "./stats";
import { inRange, spanDays, type DayRange, type PlaceboPair } from "./windows";

// One page group's numbers, day by day, summed over its pages. Built from the
// stored Search Console and Analytics history.
export type DayNumbers = {
  day: string;
  clicks: number;
  impressions: number;
  // position x impressions, so days combine into an impression-weighted average
  positionWeight: number;
  sessions: number;
  engaged: number;
  keyEvents: number;
  seconds: number;
};

export type Totals = Omit<DayNumbers, "day"> & { days: number };

export type MeasureMetric =
  | "clicks"
  | "impressions"
  | "position"
  | "conversion_rate"
  | "engagement_rate"
  | "sessions";

export function totalsIn(series: DayNumbers[], range: DayRange): Totals {
  const total: Totals = {
    days: spanDays(range.start, range.end),
    clicks: 0,
    impressions: 0,
    positionWeight: 0,
    sessions: 0,
    engaged: 0,
    keyEvents: 0,
    seconds: 0,
  };
  for (const row of series) {
    if (!inRange(row.day, range)) continue;
    total.clicks += row.clicks;
    total.impressions += row.impressions;
    total.positionWeight += row.positionWeight;
    total.sessions += row.sessions;
    total.engaged += row.engaged;
    total.keyEvents += row.keyEvents;
    total.seconds += row.seconds;
  }
  return total;
}

export function positionOf(totals: Totals): number | null {
  return totals.impressions > 0
    ? totals.positionWeight / totals.impressions
    : null;
}

function pairOf(metric: MeasureMetric, totals: Totals): RatePair {
  switch (metric) {
    case "clicks":
      return { x: totals.clicks, n: totals.days };
    case "impressions":
      return { x: totals.impressions, n: totals.days };
    case "sessions":
      return { x: totals.sessions, n: totals.days };
    case "engagement_rate":
      return { x: totals.engaged, n: totals.sessions };
    case "conversion_rate":
      return { x: totals.keyEvents, n: totals.sessions };
    case "position":
      return { x: 0, n: 0 };
  }
}

const isRate = (metric: MeasureMetric) =>
  metric === "conversion_rate" || metric === "engagement_rate";

function dailyPairs(
  metric: MeasureMetric,
  series: DayNumbers[],
  range: DayRange,
): RatePair[] {
  return series
    .filter((row) => inRange(row.day, range))
    .map((row) => {
      const single: Totals = { ...row, days: 1 };
      return pairOf(metric, single);
    });
}

export type GroupWindows = { before: Totals; after: Totals };

export type Effect = {
  metric: MeasureMetric;
  hasControl: boolean;
  // Lift metrics: test against control (or before against after with no
  // control). null when a window had no events to compare.
  lift: Lift | null;
  testChange: Lift | null;
  controlChange: Lift | null;
  // Position only: after minus before, test minus control. Negative is better.
  positionDelta: number | null;
  test: GroupWindows;
  control: GroupWindows | null;
  dispersion: number;
  // Point estimates over earlier windows with no change in them.
  placebos: number[];
};

function binomialFor(metric: MeasureMetric, pairs: RatePair[]): boolean {
  return isRate(metric) && pairs.every((pair) => pair.x <= pair.n);
}

type Ranges = {
  before: DayRange;
  after: DayRange;
};

function pointEffect(
  metric: MeasureMetric,
  test: DayNumbers[],
  control: DayNumbers[] | null,
  ranges: Ranges,
): number | null {
  const t = {
    before: totalsIn(test, ranges.before),
    after: totalsIn(test, ranges.after),
  };
  if (metric === "position") {
    const tb = positionOf(t.before);
    const ta = positionOf(t.after);
    if (tb === null || ta === null) return null;
    if (!control) return ta - tb;
    const cb = positionOf(totalsIn(control, ranges.before));
    const ca = positionOf(totalsIn(control, ranges.after));
    return cb === null || ca === null ? null : ta - tb - (ca - cb);
  }
  const tp = { pre: pairOf(metric, t.before), post: pairOf(metric, t.after) };
  if (!control) {
    return prePostLift(tp.pre, tp.post, isRate(metric))?.lift ?? null;
  }
  const cp = {
    pre: pairOf(metric, totalsIn(control, ranges.before)),
    post: pairOf(metric, totalsIn(control, ranges.after)),
  };
  return didLift(tp, cp, isRate(metric))?.lift ?? null;
}

/** Read one metric: test group against control group over the frozen before
 *  window and the after window, plus the same reading over earlier quiet
 *  stretches so the result can be judged against normal swings. */
export function measure(input: {
  metric: MeasureMetric;
  test: DayNumbers[];
  control: DayNumbers[] | null;
  before: DayRange;
  after: DayRange;
  placebos: PlaceboPair[];
}): Effect {
  const { metric, test, control } = input;
  const tw: GroupWindows = {
    before: totalsIn(test, input.before),
    after: totalsIn(test, input.after),
  };
  const cw: GroupWindows | null = control
    ? {
        before: totalsIn(control, input.before),
        after: totalsIn(control, input.after),
      }
    : null;
  const placebos = input.placebos
    .map((pair) =>
      pointEffect(metric, test, control, {
        before: pair.before,
        after: pair.after,
      }),
    )
    .filter((value): value is number => value !== null);

  if (metric === "position") {
    const tb = positionOf(tw.before);
    const ta = positionOf(tw.after);
    const cb = cw ? positionOf(cw.before) : null;
    const ca = cw ? positionOf(cw.after) : null;
    let delta: number | null = null;
    if (tb !== null && ta !== null) {
      delta = ta - tb;
      if (cw && cb !== null && ca !== null) delta -= ca - cb;
    }
    return {
      metric,
      hasControl: cw !== null,
      lift: null,
      testChange: null,
      controlChange: null,
      positionDelta: cw && (cb === null || ca === null) ? null : delta,
      test: tw,
      control: cw,
      dispersion: 1,
      placebos,
    };
  }

  const tPre = pairOf(metric, tw.before);
  const tPost = pairOf(metric, tw.after);
  const cPre = cw ? pairOf(metric, cw.before) : null;
  const cPost = cw ? pairOf(metric, cw.after) : null;
  const pairs = [tPre, tPost, ...(cPre && cPost ? [cPre, cPost] : [])];
  const binomial = binomialFor(metric, pairs);
  const phi = dispersion(
    [
      ...dailyPairs(metric, test, input.before),
      ...(control ? dailyPairs(metric, control, input.before) : []),
    ],
    binomial,
  );
  const testChange = prePostLift(tPre, tPost, binomial, phi);
  const controlChange =
    cPre && cPost ? prePostLift(cPre, cPost, binomial, phi) : null;
  const lift =
    cPre && cPost
      ? didLift(
          { pre: tPre, post: tPost },
          { pre: cPre, post: cPost },
          binomial,
          phi,
        )
      : testChange;
  return {
    metric,
    hasControl: cw !== null,
    lift,
    testChange,
    controlChange,
    positionDelta: null,
    test: tw,
    control: cw,
    dispersion: phi,
    placebos,
  };
}

export type HalfSplit = { first: number | null; second: number | null };

/** The same reading on the first and second half of the after window. A lift
 *  that fades in the second half is often a novelty effect. */
export function halves(input: {
  metric: MeasureMetric;
  test: DayNumbers[];
  control: DayNumbers[] | null;
  before: DayRange;
  after: DayRange;
}): HalfSplit | null {
  const days = spanDays(input.after.start, input.after.end);
  if (days < 14) return null;
  const mid = Math.floor(days / 2);
  const cut = new Date(
    Date.parse(`${input.after.start}T00:00:00Z`) + mid * 86400000,
  )
    .toISOString()
    .slice(0, 10);
  const prev = new Date(Date.parse(`${cut}T00:00:00Z`) - 86400000)
    .toISOString()
    .slice(0, 10);
  const part = (range: DayRange) =>
    pointEffect(input.metric, input.test, input.control, {
      before: input.before,
      after: range,
    });
  return {
    first: part({ start: input.after.start, end: prev }),
    second: part({ start: cut, end: input.after.end }),
  };
}
