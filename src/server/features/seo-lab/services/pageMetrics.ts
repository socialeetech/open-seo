import { pageKey } from "@/shared/page-key";
import type { PageDetails } from "@/server/features/seo-lab/services/pageDetails";

// Small pure helpers behind the Pages view: matching a page across WordPress,
// Search Console and GA4 (each spells the address a little differently), and
// the quick checks shown next to a page's tags.

export type GaPageTotals = {
  views: number;
  activeUsers: number;
  /** Average engaged seconds per active user, the figure GA4 shows as
   *  "average engagement time". null when nobody was active. */
  avgEngagementSeconds: number | null;
  keyEvents: number;
};

type GaRow = Record<string, string | number | null>;

/** One entry per page: GA4 can split a page across rows (host variants). */
export function groupGaPages(rows: GaRow[]): Map<string, GaPageTotals> {
  const sums = new Map<
    string,
    { views: number; users: number; seconds: number; keyEvents: number }
  >();
  for (const row of rows) {
    const key =
      typeof row.pagePath === "string" && typeof row.hostName === "string"
        ? pageKey(row.pagePath, row.hostName)
        : null;
    if (key === null) continue;
    const sum = sums.get(key) ?? {
      views: 0,
      users: 0,
      seconds: 0,
      keyEvents: 0,
    };
    sum.views += Number(row.screenPageViews ?? 0);
    sum.users += Number(row.activeUsers ?? 0);
    sum.seconds += Number(row.userEngagementDuration ?? 0);
    sum.keyEvents += Number(row.keyEvents ?? 0);
    sums.set(key, sum);
  }
  return new Map(
    [...sums].map(([key, sum]) => [
      key,
      {
        views: sum.views,
        activeUsers: sum.users,
        avgEngagementSeconds: sum.users > 0 ? sum.seconds / sum.users : null,
        keyEvents: sum.keyEvents,
      },
    ]),
  );
}

export type LandingEngagement = { sessions: number; engagementRate: number };

/** Share of search visits that stayed or did something, per landing page. */
export function groupLandingEngagement(
  rows: GaRow[],
): Map<string, LandingEngagement> {
  const sums = new Map<string, { sessions: number; engaged: number }>();
  for (const row of rows) {
    const key =
      typeof row.landingPage === "string" && typeof row.hostName === "string"
        ? pageKey(row.landingPage, row.hostName)
        : null;
    if (key === null) continue;
    const sum = sums.get(key) ?? { sessions: 0, engaged: 0 };
    sum.sessions += Number(row.sessions ?? 0);
    sum.engaged += Number(row.engagedSessions ?? 0);
    sums.set(key, sum);
  }
  return new Map(
    [...sums].flatMap(([key, sum]) =>
      sum.sessions > 0
        ? [
            [
              key,
              {
                sessions: sum.sessions,
                engagementRate: sum.engaged / sum.sessions,
              },
            ] as const,
          ]
        : [],
    ),
  );
}

/** How many times each page was scrolled to 90%. */
export function groupScrolls(rows: GaRow[]): Map<string, number> {
  const sums = new Map<string, number>();
  for (const row of rows) {
    const key =
      typeof row.pagePath === "string" && typeof row.hostName === "string"
        ? pageKey(row.pagePath, row.hostName)
        : null;
    if (key === null) continue;
    sums.set(key, (sums.get(key) ?? 0) + Number(row.eventCount ?? 0));
  }
  return sums;
}

const AI_SOURCE_NAMES: [RegExp, string][] = [
  [/chatgpt|openai/i, "ChatGPT"],
  [/perplexity/i, "Perplexity"],
  [/copilot/i, "Copilot"],
  [/gemini|bard/i, "Gemini"],
  [/claude/i, "Claude"],
  [/you\.com/i, "You.com"],
];

export type AiReferrals = {
  sessions: number;
  bySource: { source: string; sessions: number }[];
};

/** Sessions per page from AI assistants, split by which assistant sent them. */
export function groupAiReferrals(rows: GaRow[]): Map<string, AiReferrals> {
  const pages = new Map<string, Map<string, number>>();
  for (const row of rows) {
    const key =
      typeof row.landingPage === "string" && typeof row.hostName === "string"
        ? pageKey(row.landingPage, row.hostName)
        : null;
    if (key === null) continue;
    const raw = String(row.sessionSource ?? "");
    const source = AI_SOURCE_NAMES.find(([pattern]) => pattern.test(raw))?.[1];
    if (!source) continue;
    const sources = pages.get(key) ?? new Map<string, number>();
    sources.set(source, (sources.get(source) ?? 0) + Number(row.sessions ?? 0));
    pages.set(key, sources);
  }
  return new Map(
    [...pages].map(([key, sources]) => {
      const bySource = [...sources].map(([source, sessions]) => ({
        source,
        sessions,
      }));
      bySource.sort((a, b) => b.sessions - a.sessions);
      return [
        key,
        {
          sessions: bySource.reduce((sum, s) => sum + s.sessions, 0),
          bySource,
        },
      ];
    }),
  );
}

// Display limits, not ranking rules: Google truncates by pixel width, and
// these lengths are where titles and descriptions usually start to be cut.
const TITLE_LONG = 60;
const DESCRIPTION_LONG = 160;

export type PageFlag =
  | "no_meta_description"
  | "meta_description_long"
  | "seo_title_long"
  | "noindex"
  | "canonical_elsewhere"
  | "images_missing_alt";

export function pageFlags(page: {
  url: string;
  metaTitle: string | null;
  metaDescription: string | null;
  details: PageDetails | null;
}): PageFlag[] {
  const flags: PageFlag[] = [];
  if (!page.metaDescription?.trim()) flags.push("no_meta_description");
  else if (page.metaDescription.length > DESCRIPTION_LONG) {
    flags.push("meta_description_long");
  }
  if ((page.metaTitle?.length ?? 0) > TITLE_LONG) flags.push("seo_title_long");
  const { details } = page;
  if (details?.robots?.includes("noindex")) flags.push("noindex");
  if (details?.canonical && pageKey(details.canonical) !== pageKey(page.url)) {
    flags.push("canonical_elsewhere");
  }
  if ((details?.imagesMissingAlt ?? 0) > 0) flags.push("images_missing_alt");
  return flags;
}
