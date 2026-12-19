import { sort } from "remeda";
import { pageKey } from "@/shared/page-key";

// Where the people who saw a page came from, read from the address of the page
// they were on just before. Plain host matching, no outside lookups.

export type ReferrerKind =
  | "internal"
  | "search"
  | "ai"
  | "social"
  | "direct"
  | "other";

export const KIND_LABELS: Record<ReferrerKind, string> = {
  internal: "Other pages on your site",
  search: "Search engines",
  ai: "AI assistants",
  social: "Social networks",
  direct: "Direct, or no referrer",
  other: "Other websites",
};

const SEARCH =
  /(^|\.)(google|bing|duckduckgo|yahoo|yandex|baidu|ecosia|brave|startpage)\./;
const AI =
  /(^|\.)(chatgpt\.com|openai\.com|perplexity\.ai|claude\.ai|copilot\.microsoft\.com|gemini\.google\.com|you\.com)$/;
const SOCIAL =
  /(^|\.)(facebook|instagram|linkedin|lnkd|t\.co|twitter|x\.com|youtube|youtu|pinterest|reddit|whatsapp|quora|threads)(\.|$)/;

const bare = (host: string) => host.toLowerCase().replace(/^www\./, "");

export type Referrer = {
  kind: ReferrerKind;
  /** The host for outside sites, the page key for pages on this site. */
  label: string;
  /** For pages on this site: the page key, so it can be matched to a page. */
  key: string | null;
};

export function classifyReferrer(raw: string, ownHost: string): Referrer {
  const value = raw.trim();
  if (value === "" || value === "(not set)" || value === "(direct)") {
    return { kind: "direct", label: "Direct", key: null };
  }
  let host: string;
  try {
    host = bare(new URL(value).hostname);
  } catch {
    return { kind: "other", label: value.slice(0, 60), key: null };
  }
  if (host === bare(ownHost)) {
    return { kind: "internal", label: host, key: pageKey(value) };
  }
  if (AI.test(host)) return { kind: "ai", label: host, key: null };
  if (SEARCH.test(host)) return { kind: "search", label: host, key: null };
  if (SOCIAL.test(host)) return { kind: "social", label: host, key: null };
  return { kind: "other", label: host, key: null };
}

export type ReferrerRow = { referrer: string; views: number };

export type ReferrerSummary = {
  total: number;
  byKind: Array<{ kind: ReferrerKind; views: number; share: number }>;
  /** Pages on this site that sent people here, most first. */
  internal: Array<{ key: string; views: number }>;
  /** Outside sites, most first, with what kind they are. */
  outside: Array<{ host: string; kind: ReferrerKind; views: number }>;
  /** Views that came from the page itself (a reload or a jump link). */
  selfViews: number;
};

const TOP = 15;
const byDesc = <T extends { views: number }>(a: T, b: T) => b.views - a.views;

export function summariseReferrers(
  rows: ReferrerRow[],
  ownHost: string,
  selfKey: string,
): ReferrerSummary {
  const kinds = new Map<ReferrerKind, number>();
  const internal = new Map<string, number>();
  const outside = new Map<string, { kind: ReferrerKind; views: number }>();
  let selfViews = 0;
  let total = 0;
  for (const row of rows) {
    if (row.views <= 0) continue;
    const ref = classifyReferrer(row.referrer, ownHost);
    if (ref.kind === "internal" && ref.key === selfKey) {
      selfViews += row.views;
      continue;
    }
    total += row.views;
    kinds.set(ref.kind, (kinds.get(ref.kind) ?? 0) + row.views);
    if (ref.kind === "internal" && ref.key) {
      internal.set(ref.key, (internal.get(ref.key) ?? 0) + row.views);
    } else if (ref.kind !== "direct" && ref.kind !== "internal") {
      const seen = outside.get(ref.label);
      outside.set(ref.label, {
        kind: ref.kind,
        views: (seen?.views ?? 0) + row.views,
      });
    }
  }
  return {
    total,
    byKind: sort(
      [...kinds].map(([kind, views]) => ({
        kind,
        views,
        share: total > 0 ? views / total : 0,
      })),
      byDesc,
    ),
    internal: sort(
      [...internal].map(([key, views]) => ({ key, views })),
      byDesc,
    ).slice(0, TOP),
    outside: sort(
      [...outside].map(([host, v]) => ({ host, ...v })),
      byDesc,
    ).slice(0, TOP),
    selfViews,
  };
}
