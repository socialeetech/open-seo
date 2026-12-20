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
const MAX_PROFILES = 12;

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

async function getTotals(projectId: string) {
  const links = (await profileSources(projectId)).slice(0, MAX_PROFILES);
  if (links.length === 0)
    return { profiles: [] as ProfileRow[], combined: null };

  const end = Date.now() - LAG_DAYS * DAY_MS;
  const currentStart = end - (WINDOW_DAYS - 1) * DAY_MS;
  const previousEnd = currentStart - DAY_MS;
  const previousStart = previousEnd - (WINDOW_DAYS - 1) * DAY_MS;

  const profiles = await Promise.all(
    links.map(async (link): Promise<ProfileRow> => {
      try {
        const token = await getGoogleAccessToken({
          userId: link.connectedByUserId,
          providerId: GBP_OAUTH_PROVIDER_ID,
          accountId: link.googleAccountId,
        });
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
  };
}

type DaySeries = Array<{ date: string; value: number }>;

const toSeries = (map: Map<string, number>): DaySeries =>
  [...map].map(([date, value]) => ({ date, value }));

/** Daily views, calls, website clicks and directions, added up across every
 *  linked profile, for building months. null when no profile is linked. */
async function getDaily(
  projectId: string,
  start: string,
  end: string,
): Promise<Record<keyof ProfileTotals, DaySeries> | null> {
  const links = (await profileSources(projectId)).slice(0, 8);
  if (links.length === 0) return null;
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
        const token = await getGoogleAccessToken({
          userId: link.connectedByUserId,
          providerId: GBP_OAUTH_PROVIDER_ID,
          accountId: link.googleAccountId,
        });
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
    views: toSeries(sums.views),
    calls: toSeries(sums.calls),
    websiteClicks: toSeries(sums.websiteClicks),
    directions: toSeries(sums.directions),
  };
}

export const LocalTotalsService = { getTotals, getDaily };
