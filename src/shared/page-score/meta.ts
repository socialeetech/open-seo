import { buildPageScorecard } from "./scorecard";
import type { PageCheckId, PageScoreInput } from "./types";

// Names and weights of the checks, read from the checks themselves so the list
// and the scoring can't drift apart. They don't depend on any page's numbers.
const blank: PageScoreInput = {
  url: "",
  wpType: null,
  title: null,
  metaTitle: null,
  metaDescription: null,
  wordCount: null,
  modifiedAt: null,
  details: null,
  search: null,
  analytics: null,
  speed: null,
  now: new Date(0),
};

export const PAGE_CHECK_META = buildPageScorecard(blank).checks.map((c) => ({
  id: c.id,
  label: c.label,
  group: c.group,
  weight: c.weight,
}));

/** The check where this page loses the most points, from its stored results
 *  (0 to 100 each, null where it couldn't be read). */
export function weakestCheck(
  results: Partial<Record<PageCheckId, number | null>>,
): { id: PageCheckId; label: string } | null {
  let worst: { id: PageCheckId; label: string; loss: number } | null = null;
  for (const meta of PAGE_CHECK_META) {
    const points = results[meta.id];
    if (points === null || points === undefined) continue;
    const loss = meta.weight * (1 - points / 100);
    if (loss > 0 && (worst === null || loss > worst.loss)) {
      worst = { id: meta.id, label: meta.label, loss };
    }
  }
  return worst ? { id: worst.id, label: worst.label } : null;
}
