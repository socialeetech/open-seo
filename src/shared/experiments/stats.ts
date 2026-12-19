// The maths behind an experiment readout. Plain functions, no data access.
//
// Experiments here are before/after readings with control pages, not
// randomized tests. So the numbers are laid out as honest evidence: a lift, a
// range it could plausibly sit in, and how big a swing is normal with no change
// at all. Nothing here claims proof.

export const Z_ALPHA = 1.96; // two-sided 95%
export const Z_POWER = 0.8416; // 80% power

/** x of n: events out of sessions, or a count over a number of days. */
export type RatePair = { x: number; n: number };

/** Standard normal CDF (Abramowitz and Stegun 7.1.26, error under 1e-7). */
export function normalCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const tail =
    d *
    t *
    (0.3193815 +
      t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - tail : tail;
}

export function twoSidedP(z: number): number {
  return 2 * (1 - normalCdf(Math.abs(z)));
}

const rateOf = (pair: RatePair) => pair.x / pair.n;

/** Variance of ln(rate). Binomial when x is a share of n; Poisson for counts. */
function logVar(pair: RatePair, binomial: boolean): number {
  const poisson = 1 / pair.x;
  if (!binomial) return poisson;
  return Math.max(poisson - 1 / pair.n, 1e-9);
}

export type Lift = {
  // Relative change, 0.12 = +12%.
  lift: number;
  low: number;
  high: number;
  z: number;
  p: number;
};

function liftFrom(logRatio: number, variance: number): Lift {
  const se = Math.sqrt(variance);
  return {
    lift: Math.exp(logRatio) - 1,
    low: Math.exp(logRatio - Z_ALPHA * se) - 1,
    high: Math.exp(logRatio + Z_ALPHA * se) - 1,
    z: se > 0 ? logRatio / se : 0,
    p: se > 0 ? twoSidedP(logRatio / se) : 1,
  };
}

const usable = (pair: RatePair) => pair.x > 0 && pair.n > 0;

/** Pre to post change for one group. null when a window has no events. */
export function prePostLift(
  pre: RatePair,
  post: RatePair,
  binomial: boolean,
  spread = 1,
): Lift | null {
  if (!usable(pre) || !usable(post)) return null;
  const logRatio = Math.log(rateOf(post) / rateOf(pre));
  const variance = spread * (logVar(pre, binomial) + logVar(post, binomial));
  return liftFrom(logRatio, variance);
}

/** Difference in differences: the test group's change relative to what the
 *  control group did over the same two windows. */
export function didLift(
  test: { pre: RatePair; post: RatePair },
  control: { pre: RatePair; post: RatePair },
  binomial: boolean,
  spread = 1,
): Lift | null {
  const all = [test.pre, test.post, control.pre, control.post];
  if (!all.every(usable)) return null;
  const logRatio =
    Math.log(rateOf(test.post) / rateOf(test.pre)) -
    Math.log(rateOf(control.post) / rateOf(control.pre));
  const variance =
    spread * all.reduce((sum, pair) => sum + logVar(pair, binomial), 0);
  return liftFrom(logRatio, variance);
}

/** How much more the daily numbers wander than a coin-flip model says they
 *  should (1 = not at all). Pages share visitors across days, so this is
 *  nearly always above 1, and it widens every range. Floors at 1, tops at 25. */
export function dispersion(daily: RatePair[], binomial: boolean): number {
  const days = daily.filter((d) => d.n > 0);
  const totalX = days.reduce((sum, d) => sum + d.x, 0);
  const totalN = days.reduce((sum, d) => sum + d.n, 0);
  if (days.length < 4 || totalX <= 0 || totalN <= 0) return 1;
  const p = totalX / totalN;
  if (binomial && p >= 1) return 1;
  let chi = 0;
  for (const day of days) {
    const expected = day.n * p;
    const spread = binomial ? expected * (1 - p) : expected;
    if (spread > 0) chi += (day.x - expected) ** 2 / spread;
  }
  return Math.min(25, Math.max(1, chi / (days.length - 1)));
}

/** Sessions needed in the test group's after-window to see a relative change
 *  of `effect` (0.2 = 20%) at 95% confidence and 80% power. `arms` is 2 with no
 *  control pages and 4 with them (every extra window adds noise). */
export function sessionsNeeded(input: {
  rate: number;
  effect: number;
  dispersion: number;
  arms: 2 | 4;
}): number | null {
  const { rate, effect, dispersion: phi, arms } = input;
  if (!(rate > 0) || rate >= 1 || !(effect > 0)) return null;
  const step = Math.log(1 + effect);
  const need =
    (arms * phi * (1 - rate) * (Z_ALPHA + Z_POWER) ** 2) / (rate * step * step);
  return Math.ceil(need);
}

/** The smallest relative change the sessions seen so far could have picked up. */
export function smallestDetectable(input: {
  rate: number;
  sessions: number;
  dispersion: number;
  arms: 2 | 4;
}): number | null {
  const { rate, sessions, dispersion: phi, arms } = input;
  if (!(rate > 0) || rate >= 1 || !(sessions > 0)) return null;
  const se = Math.sqrt((arms * phi * (1 - rate)) / (rate * sessions));
  return Math.exp((Z_ALPHA + Z_POWER) * se) - 1;
}
