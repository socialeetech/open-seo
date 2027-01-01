// Who else shows up in the top 10 for the keywords a site tracks. A domain
// that appears for many of them is a real search competitor, whatever the
// business calls it. Pure so it can be tested without a database.

export type SerpRow = {
  trackingKeywordId: string;
  device: "desktop" | "mobile";
  rank: number;
  domain: string;
  url: string;
};

export type OverlapRow = {
  domain: string;
  /** Tracked keywords where it ranks in the top 10. */
  keywords: number;
  /** keywords divided by the keywords that have a saved top 10. */
  share: number;
  bestRank: number;
  avgRank: number;
  /** Its page that appears most often. */
  topUrl: string;
  samples: Array<{ keyword: string; rank: number }>;
  /** A site where anyone can post (YouTube, Quora...), not a business rival. */
  platform: boolean;
};

// Sites where a result is somebody's post, not a rival's page. Shown, but
// flagged so they can be hidden.
const PLATFORM_DOMAINS = new Set([
  "youtube.com",
  "facebook.com",
  "instagram.com",
  "quora.com",
  "reddit.com",
  "linkedin.com",
  "pinterest.com",
  "x.com",
  "twitter.com",
  "wikipedia.org",
  "medium.com",
  "github.com",
]);
const SAMPLES_PER_DOMAIN = 3;

export function bareDomain(domain: string): string {
  return domain.toLowerCase().replace(/^www\./, "");
}

export function isPlatform(domain: string): boolean {
  const parts = domain.split(".");
  // en.wikipedia.org and m.youtube.com count as their parent site.
  return PLATFORM_DOMAINS.has(parts.slice(-2).join("."));
}

function sameSite(domain: string, own: string): boolean {
  return domain === own || domain.endsWith(`.${own}`);
}

export function summarizeOverlap({
  rows,
  keywordText,
  ownDomains,
  limit,
}: {
  rows: SerpRow[];
  keywordText: Map<string, string>;
  ownDomains: string[];
  limit: number;
}): { keywordsWithResults: number; rows: OverlapRow[] } {
  const own = ownDomains.map(bareDomain);
  const keywordIds = new Set<string>();
  // One entry per (domain, keyword): the best rank across devices.
  const best = new Map<
    string,
    { domain: string; keywordId: string; rank: number; url: string }
  >();
  for (const row of rows) {
    keywordIds.add(row.trackingKeywordId);
    const domain = bareDomain(row.domain);
    if (own.some((site) => sameSite(domain, site))) continue;
    const key = `${domain}|${row.trackingKeywordId}`;
    const seen = best.get(key);
    if (!seen || row.rank < seen.rank) {
      best.set(key, {
        domain,
        keywordId: row.trackingKeywordId,
        rank: row.rank,
        url: row.url,
      });
    }
  }

  const byDomain = new Map<
    string,
    Array<{ keywordId: string; rank: number; url: string }>
  >();
  for (const entry of best.values()) {
    const list = byDomain.get(entry.domain) ?? [];
    list.push(entry);
    byDomain.set(entry.domain, list);
  }

  const total = keywordIds.size;
  const summary: OverlapRow[] = [...byDomain].map(([domain, entries]) => {
    const urlCounts = new Map<string, number>();
    for (const entry of entries) {
      urlCounts.set(entry.url, (urlCounts.get(entry.url) ?? 0) + 1);
    }
    const byCount = [...urlCounts];
    byCount.sort((a, b) => b[1] - a[1]);
    const topUrl = byCount[0]?.[0] ?? entries[0].url;
    const ranks = entries.map((entry) => entry.rank);
    const ordered = [...entries];
    ordered.sort((a, b) => a.rank - b.rank);
    return {
      domain,
      keywords: entries.length,
      share: total === 0 ? 0 : entries.length / total,
      bestRank: Math.min(...ranks),
      avgRank: ranks.reduce((sum, rank) => sum + rank, 0) / ranks.length,
      topUrl,
      samples: ordered.slice(0, SAMPLES_PER_DOMAIN).map((entry) => ({
        keyword: keywordText.get(entry.keywordId) ?? "",
        rank: entry.rank,
      })),
      platform: isPlatform(domain),
    };
  });

  summary.sort(
    (a, b) =>
      b.keywords - a.keywords ||
      a.avgRank - b.avgRank ||
      a.domain.localeCompare(b.domain),
  );
  return { keywordsWithResults: total, rows: summary.slice(0, limit) };
}
