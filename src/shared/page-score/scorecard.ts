// A 0-100 score for one page, and the fixes ranked by how many points each
// would add. Pure: the service gathers the inputs.

import {
  canonicalCheck,
  depthCheck,
  descriptionCheck,
  h1Check,
  imageAltCheck,
  indexableCheck,
  structureCheck,
  titleCheck,
} from "./checksPage";
import { bylineCheck, freshnessCheck, internalLinksCheck } from "./checksTrust";
import {
  ctrCheck,
  engagementCheck,
  fieldVitalsCheck,
  momentumCheck,
  seenInSearchCheck,
  speedCheck,
} from "./checksSignals";
import type {
  PageScoreAction,
  PageScoreCheck,
  PageScoreInput,
  PageScorecard,
} from "./types";

const STRONG = 80;
const OKAY = 60;
const NEEDS_WORK = 40;
const MIN_IMPRESSIONS = 100;

function labelFor(score: number): NonNullable<PageScorecard["label"]> {
  if (score >= STRONG) return "Strong";
  if (score >= OKAY) return "Okay";
  if (score >= NEEDS_WORK) return "Needs work";
  return "Weak";
}

/** What to do first, read from where the page sits in search. Rough guide
 *  from how ranking problems usually show up; not a diagnosis. */
function focusFor(
  input: PageScoreInput,
  checks: PageScoreCheck[],
): string | null {
  const { search } = input;
  if (!search || search.position === null) return null;
  if (search.impressions < MIN_IMPRESSIONS) return null;
  const ctr = checks.find((c) => c.id === "ctr")?.points ?? 1;
  if (search.position <= 10) {
    return ctr < 0.75
      ? "Ranks on page one but gets fewer clicks than usual: rewrite the title and description first."
      : "Ranks on page one and gets its clicks: protect it, and keep it current.";
  }
  if (search.position <= 30) {
    return "Google finds it but doesn't rank it well: cover what searchers want more fully and link to it from stronger pages.";
  }
  return "Far from page one for what it shows for: check it targets the right query, or rebuild it around a narrower one.";
}

export function buildPageScorecard(input: PageScoreInput): PageScorecard {
  const checks: PageScoreCheck[] = [
    indexableCheck(input),
    canonicalCheck(input),
    seenInSearchCheck(input),
    titleCheck(input),
    descriptionCheck(input),
    h1Check(input),
    structureCheck(input),
    depthCheck(input),
    imageAltCheck(input),
    internalLinksCheck(input),
    bylineCheck(input),
    freshnessCheck(input),
    ctrCheck(input),
    momentumCheck(input),
    speedCheck(input),
    fieldVitalsCheck(input),
    engagementCheck(input),
  ];
  const scored = checks.filter((c) => c.points !== null);
  const total = scored.reduce((s, c) => s + c.weight, 0);
  const earned = scored.reduce((s, c) => s + c.weight * (c.points ?? 0), 0);
  const score = total === 0 ? null : Math.round((earned / total) * 100);

  const actions: PageScoreAction[] = scored.flatMap((c) => {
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
    focus: focusFor(input, checks),
    skipped: checks.filter((c) => c.points === null).map((c) => c.label),
  };
}
