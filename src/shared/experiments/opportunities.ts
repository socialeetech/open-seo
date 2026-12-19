import { sort } from "remeda";

// Where a test is most likely to pay off: pages with real traffic that turn
// fewer visits into key events (leads, sales) than the site's typical page.

export type PageStat = {
  page: string; // normalized key
  sessions: number;
  engaged: number;
  keyEvents: number;
  seconds: number;
  impressions: number;
  clicks: number;
  position: number | null;
};

export type Opportunity = {
  page: string;
  sessions: number;
  rate: number;
  benchmark: number;
  // What reaching the benchmark would add per month.
  extraPerMonth: number;
  reasons: string[];
  tested: boolean;
};

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = sort(values, (a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[mid] ?? 0)
    : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

export function conversionOpportunities(input: {
  pages: PageStat[];
  days: number;
  minSessions?: number;
  testedKeys: Set<string>;
  limit?: number;
}): { benchmark: number; items: Opportunity[] } {
  const minSessions = input.minSessions ?? 100;
  const qualified = input.pages.filter((p) => p.sessions >= minSessions);
  const rates = qualified.map((p) => p.keyEvents / p.sessions);
  const pooled =
    qualified.reduce((s, p) => s + p.keyEvents, 0) /
    Math.max(
      1,
      qualified.reduce((s, p) => s + p.sessions, 0),
    );
  const benchmark = median(rates) > 0 ? median(rates) : pooled;
  if (!(benchmark > 0)) return { benchmark: 0, items: [] };
  const scale = 30 / input.days;
  const candidates = qualified
    .map((p): Opportunity => {
      const rate = p.keyEvents / p.sessions;
      const reasons: string[] = [];
      if (p.keyEvents === 0) reasons.push("No key events at all");
      const engagement = p.engaged / p.sessions;
      if (engagement < 0.4) {
        reasons.push(`Only ${(engagement * 100).toFixed(0)}% of visits engage`);
      }
      const seconds = p.seconds / p.sessions;
      if (seconds < 15)
        reasons.push(`Visitors stay about ${seconds.toFixed(0)}s`);
      const ctr = p.impressions > 0 ? p.clicks / p.impressions : null;
      if (
        ctr !== null &&
        p.position !== null &&
        p.position <= 10 &&
        p.impressions >= 500 &&
        ctr < 0.02
      ) {
        reasons.push("Ranks on page one but few searchers click");
      }
      return {
        page: p.page,
        sessions: p.sessions,
        rate,
        benchmark,
        extraPerMonth: Math.max(0, (benchmark - rate) * p.sessions * scale),
        reasons,
        tested: input.testedKeys.has(p.page),
      };
    })
    .filter((o) => o.rate < benchmark);
  const items = sort(
    candidates,
    (a, b) => b.extraPerMonth - a.extraPerMonth,
  ).slice(0, input.limit ?? 10);
  return { benchmark, items };
}
