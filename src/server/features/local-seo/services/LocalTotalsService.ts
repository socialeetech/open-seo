import { GbpClient } from "@/server/lib/gbpClient";
import { getGoogleAccessToken } from "@/server/features/google/googleOAuth";
import { GbpExtraLocationRepository } from "@/server/features/local-seo/repositories/GbpExtraLocationRepository";
import { GbpRepository } from "@/server/features/local-seo/repositories/GbpRepository";
import { GBP_OAUTH_PROVIDER_ID } from "@/shared/gbp";
import {
  addTotals,
  dailyField,
  EMPTY_TOTALS,
  totalsBetween,
  type ProfileTotals,
} from "@/shared/gbp/totals";

const DAY_MS = 86_400_000;
const WINDOW_DAYS = 28;
// Google's performance numbers trail by a few days. One call per profile, so
// the cap keeps a request well inside the Worker's outbound-call budget.
const LAG_DAYS = 3;
// A brand can have hundreds of stores, so profiles are read a page at a time
// and the caller adds the pages up. The first monthly page is smaller because
// it shares a request with the other sources.
const TOTALS_PAGE = 20;
export const DAILY_FIRST_PAGE = 8;
export const DAILY_PAGE = 20;

const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export type ProfileRow = {
  trackerId: string;
  title: string;
  current: ProfileTotals | null;
  previous: ProfileTotals | null;
  error: string | null;
};

type ProfileSource = {
  trackerId: string;
  title: string;
  locationName: string;
  connectedByUserId: string;
  googleAccountId: string;
};

/** Every profile on the project: those linked to a tracker, then the extra
 *  locations added beside them, each location once. */
async function profileSources(projectId: string): Promise<ProfileSource[]> {
  const [links, extras] = await Promise.all([
    GbpRepository.listLinks(projectId),
    GbpExtraLocationRepository.listByProjectId(projectId),
  ]);
  const seen = new Set<string>();
  const out: ProfileSource[] = [];
  for (const item of [
    ...links,
    ...extras.map((x) => ({ ...x, trackerId: `extra-${x.id}` })),
  ]) {
    if (seen.has(item.locationName)) continue;
    seen.add(item.locationName);
    out.push(item);
  }
  return out;
}

/** One access token per Google account for a whole request, not one per store. */
function tokenReader() {
  const cache = new Map<string, Promise<string>>();
  return (link: { connectedByUserId: string; googleAccountId: string }) => {
    const key = `${link.connectedByUserId}:${link.googleAccountId}`;
    let token = cache.get(key);
    if (!token) {
      token = getGoogleAccessToken({
        userId: link.connectedByUserId,
        providerId: GBP_OAUTH_PROVIDER_ID,
        accountId: link.googleAccountId,
      });
      cache.set(key, token);
    }
    return token;
  };
}

async function getTotals(projectId: string, page: number) {
  const all = await profileSources(projectId);
  const pages = Math.max(1, Math.ceil(all.length / TOTALS_PAGE));
  const links = all.slice(page * TOTALS_PAGE, (page + 1) * TOTALS_PAGE);
  if (links.length === 0)
    return {
      profiles: [] as ProfileRow[],
      combined: null,
      total: all.length,
      pages,
    };
  const tokenFor = tokenReader();

  const end = Date.now() - LAG_DAYS * DAY_MS;
  const currentStart = end - (WINDOW_DAYS - 1) * DAY_MS;
  const previousEnd = currentStart - DAY_MS;
  const previousStart = previousEnd - (WINDOW_DAYS - 1) * DAY_MS;

  const profiles = await Promise.all(
    links.map(async (link): Promise<ProfileRow> => {
      try {
        const token = await tokenFor(link);
        const insights = await GbpClient.getInsights(
          token,
          link.locationName,
          isoDay(previousStart),
          isoDay(end),
        );
        return {
          trackerId: link.trackerId,
          title: link.title,
          current: totalsBetween(insights, isoDay(currentStart), isoDay(end)),
          previous: totalsBetween(
            insights,
            isoDay(previousStart),
            isoDay(previousEnd),
          ),
          error: null,
        };
      } catch (error) {
        console.error("Combined GBP read failed", link.locationName, error);
        return {
          trackerId: link.trackerId,
          title: link.title,
          current: null,
          previous: null,
          error: "Couldn't be read.",
        };
      }
    }),
  );

  const sum = (pick: (row: ProfileRow) => ProfileTotals | null) =>
    profiles.reduce((acc, row) => {
      const totals = pick(row);
      return totals ? addTotals(acc, totals) : acc;
    }, EMPTY_TOTALS);
  return {
    profiles,
    combined: {
      current: sum((row) => row.current),
      previous: sum((row) => row.previous),
      days: WINDOW_DAYS,
    },
    total: all.length,
    pages,
  };
}

type DaySeries = Array<{ date: string; value: number }>;

const toSeries = (map: Map<string, number>): DaySeries =>
  [...map].map(([date, value]) => ({ date, value }));

/** The profiles one monthly page reads: a short first page, then full ones. */
function dailySlice<T>(all: T[], page: number): T[] {
  if (page === 0) return all.slice(0, DAILY_FIRST_PAGE);
  const from = DAILY_FIRST_PAGE + (page - 1) * DAILY_PAGE;
  return all.slice(from, from + DAILY_PAGE);
}

/** Daily views, calls, website clicks and directions, added up across one page
 *  of the linked profiles, for building months. `pages` says how many pages
 *  there are, and the series is null when this page has no profile. */
async function getDaily(
  projectId: string,
  start: string,
  end: string,
  page: number,
): Promise<{
  series: Record<keyof ProfileTotals, DaySeries> | null;
  pages: number;
}> {
  const all = await profileSources(projectId);
  const pages =
    1 + Math.max(0, Math.ceil((all.length - DAILY_FIRST_PAGE) / DAILY_PAGE));
  const links = dailySlice(all, page);
  if (links.length === 0) return { series: null, pages };
  const tokenFor = tokenReader();
  const fields = ["views", "calls", "websiteClicks", "directions"] as const;
  const sums: Record<keyof ProfileTotals, Map<string, number>> = {
    views: new Map(),
    calls: new Map(),
    websiteClicks: new Map(),
    directions: new Map(),
  };
  await Promise.all(
    links.map(async (link) => {
      try {
        const token = await tokenFor(link);
        const insights = await GbpClient.getInsights(
          token,
          link.locationName,
          start,
          end,
        );
        for (const field of fields) {
          for (const day of dailyField(insights, field)) {
            const map = sums[field];
            map.set(day.date, (map.get(day.date) ?? 0) + day.value);
          }
        }
      } catch (error) {
        console.error("Monthly GBP read failed", link.locationName, error);
      }
    }),
  );
  return {
    series: {
      views: toSeries(sums.views),
      calls: toSeries(sums.calls),
      websiteClicks: toSeries(sums.websiteClicks),
      directions: toSeries(sums.directions),
    },
    pages,
  };
}

export const LocalTotalsService = { getTotals, getDaily };
