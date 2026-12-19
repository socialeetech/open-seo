import { sort } from "remeda";

// Picks control pages for an experiment: pages that look like the test pages
// in size, and that nobody touched in the span. A control that gets edited, or
// that is far smaller or bigger than the test pages, says little.

export type PageSize = {
  page: string; // normalized key
  sessions: number;
  impressions: number;
};

export function suggestControls(input: {
  testKeys: string[];
  pages: PageSize[];
  changedKeys: Set<string>;
  count?: number;
}): string[] {
  const test = new Set(input.testKeys);
  const tests = input.pages.filter((p) => test.has(p.page));
  const useSessions = tests.some((p) => p.sessions > 0);
  const size = (p: PageSize) => (useSessions ? p.sessions : p.impressions);
  const testMean =
    tests.length > 0
      ? tests.reduce((sum, p) => sum + size(p), 0) / tests.length
      : 0;
  if (testMean <= 0) return [];
  const target = Math.log(testMean);
  const candidates = input.pages
    .filter(
      (p) =>
        !test.has(p.page) &&
        !input.changedKeys.has(p.page) &&
        size(p) >= testMean * 0.3 &&
        size(p) <= testMean * 3,
    )
    .map((p) => ({ page: p.page, gap: Math.abs(Math.log(size(p)) - target) }));
  return sort(candidates, (a, b) => a.gap - b.gap)
    .slice(0, input.count ?? 6)
    .map((p) => p.page);
}
