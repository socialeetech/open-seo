// A 0-100 score for one Business Profile, and the fixes ranked by how many
// points each would add. Pure: the service gathers the inputs.

import {
  mediaCheck,
  napCheck,
  postsCheck,
  repliesCheck,
  reviewsCheck,
} from "./checksActivity";
import { basicsCheck, keywordsCheck } from "./checksBasics";
import {
  categoryCheck,
  descriptionCheck,
  servicesCheck,
  titleCheck,
} from "./checksProfile";
import type {
  ScoreAction,
  ScoreCheck,
  ScoreInput,
  Scorecard,
} from "./scoreTypes";

const STRONG = 80;
const OKAY = 60;
const NEEDS_WORK = 40;

function labelFor(score: number): NonNullable<Scorecard["label"]> {
  if (score >= STRONG) return "Strong";
  if (score >= OKAY) return "Okay";
  if (score >= NEEDS_WORK) return "Needs work";
  return "Weak";
}

export function buildScorecard(input: ScoreInput): Scorecard {
  const checks: ScoreCheck[] = [
    categoryCheck(input),
    reviewsCheck(input),
    repliesCheck(input),
    servicesCheck(input),
    napCheck(input),
    mediaCheck(input),
    descriptionCheck(input),
    basicsCheck(input),
    titleCheck(input),
    postsCheck(input),
    keywordsCheck(input),
  ];
  const scored = checks.filter((c) => c.points !== null);
  const total = scored.reduce((s, c) => s + c.weight, 0);
  const earned = scored.reduce((s, c) => s + c.weight * (c.points ?? 0), 0);
  const score = total === 0 ? null : Math.round((earned / total) * 100);

  const actions: ScoreAction[] = scored.flatMap((c) => {
    const loss = ((c.weight * (1 - (c.points ?? 0))) / total) * 100;
    return c.actions.map((a) => ({
      ...a,
      checkId: c.id,
      checkLabel: c.label,
      gain: Math.round((loss / c.actions.length) * 10) / 10,
    }));
  });
  actions.sort((a, b) => b.gain - a.gain);

  return {
    score,
    label: score === null ? null : labelFor(score),
    checks,
    actions,
    skipped: checks.filter((c) => c.points === null).map((c) => c.label),
  };
}
