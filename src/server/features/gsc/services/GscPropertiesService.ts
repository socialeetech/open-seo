import { AppError } from "@/server/lib/errors";
import { createGscClient } from "@/server/lib/gscClient";
import { GscConnectionRepository } from "@/server/features/gsc/repositories/GscConnectionRepository";
import { GscExtraPropertyRepository } from "@/server/features/gsc/repositories/GscExtraPropertyRepository";
import { GscService } from "@/server/features/gsc/services/GscService";
import {
  combineTotals,
  mergeDaily,
  totalsFromDaily,
  type DailyRow,
  type PropertyTotals,
} from "@/server/features/gsc/combineProperties";

const SITE_UNVERIFIED_PERMISSION = "siteUnverifiedUser";
const DAY_MS = 86_400_000;

type PropertyRef = {
  id: string;
  kind: "primary" | "extra";
  siteUrl: string;
  platform: string | null;
  platformHandle: string | null;
  connectedAccountEmail: string | null;
  connectedByUserId: string;
  gscAccountId: string | null;
};

async function listProperties(projectId: string): Promise<PropertyRef[]> {
  const [primary, extras] = await Promise.all([
    GscConnectionRepository.getByProjectId(projectId),
    GscExtraPropertyRepository.listByProjectId(projectId),
  ]);
  const refs: PropertyRef[] = [];
  if (primary) refs.push({ ...primary, kind: "primary" });
  for (const extra of extras) {
    if (primary && extra.siteUrl === primary.siteUrl) continue;
    refs.push({ ...extra, kind: "extra" });
  }
  return refs;
}

/** Add another verified property (a YouTube or Instagram property, a second
 *  site) to a project. Checked against the user's own Search Console list. */
async function addProperty(input: {
  projectId: string;
  organizationId: string;
  userId: string;
  accountId: string;
  siteUrl: string;
  /** The member's account list, when the caller already has it. */
  accounts?: Awaited<
    ReturnType<typeof GscService.listSitesForUserWithGrantStatus>
  >["accounts"];
}) {
  const accounts =
    input.accounts ??
    (await GscService.listSitesForUserWithGrantStatus(input.userId)).accounts;
  const account = accounts.find((item) => item.accountId === input.accountId);
  const site = account?.sites.find((item) => item.siteUrl === input.siteUrl);
  if (!account || !site) {
    throw new AppError(
      "NOT_FOUND",
      "That Search Console property isn't available on your connected Google account.",
    );
  }
  if (site.permissionLevel === SITE_UNVERIFIED_PERMISSION) {
    throw new AppError(
      "FORBIDDEN",
      "You don't have verified access to that Search Console property.",
    );
  }
  return GscExtraPropertyRepository.add({
    projectId: input.projectId,
    organizationId: input.organizationId,
    siteUrl: input.siteUrl,
    platform: site.platformProperty?.platform ?? null,
    platformHandle: site.platformProperty?.handle ?? null,
    connectedByUserId: input.userId,
    gscAccountId: input.accountId,
    connectedAccountEmail: account.email,
  });
}

export const MAX_EXTRA_GSC_PROPERTIES = 8;

/**
 * Makes the project's extra properties match a chosen set. Only properties the
 * member can see are removed, so another member's extras are left alone.
 */
async function syncExtras(input: {
  projectId: string;
  organizationId: string;
  userId: string;
  extras: { accountId: string; siteUrl: string }[];
}): Promise<{ added: number; removed: number }> {
  const primary = await GscConnectionRepository.getByProjectId(input.projectId);
  const wanted = new Map<string, { accountId: string; siteUrl: string }>();
  for (const extra of input.extras) {
    if (primary?.siteUrl === extra.siteUrl) continue;
    wanted.set(extra.siteUrl, extra);
  }
  if (wanted.size > MAX_EXTRA_GSC_PROPERTIES) {
    throw new AppError(
      "VALIDATION_ERROR",
      `Add up to ${MAX_EXTRA_GSC_PROPERTIES} more Search Console properties beside the main one.`,
    );
  }
  const { accounts } = await GscService.listSitesForUserWithGrantStatus(
    input.userId,
  );
  const visible = new Set(
    accounts.flatMap((account) => account.sites.map((site) => site.siteUrl)),
  );
  const current = await GscExtraPropertyRepository.listByProjectId(
    input.projectId,
  );
  let removed = 0;
  for (const row of current) {
    if (wanted.has(row.siteUrl) || !visible.has(row.siteUrl)) continue;
    await GscExtraPropertyRepository.remove({
      projectId: input.projectId,
      id: row.id,
    });
    removed += 1;
  }
  const have = new Set(current.map((row) => row.siteUrl));
  let added = 0;
  for (const extra of wanted.values()) {
    if (have.has(extra.siteUrl)) continue;
    await addProperty({ ...input, ...extra, accounts });
    added += 1;
  }
  return { added, removed };
}

async function removeProperty(input: { projectId: string; id: string }) {
  await GscExtraPropertyRepository.remove(input);
}

function isoDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

async function dailyRows(
  property: PropertyRef,
  startDate: string,
  endDate: string,
): Promise<DailyRow[]> {
  const client = createGscClient({
    userId: property.connectedByUserId,
    gscAccountId: property.gscAccountId ?? undefined,
  });
  const rows = await client.querySearchAnalytics(property.siteUrl, {
    startDate,
    endDate,
    dimensions: ["date"],
    rowLimit: 1000,
    dataState: "final",
  });
  return rows
    .filter((row) => row.keys?.[0])
    .map((row) => ({
      date: row.keys![0],
      clicks: row.clicks,
      impressions: row.impressions,
      position: row.position ?? 0,
    }));
}

type PropertyResult = {
  id: string;
  kind: "primary" | "extra";
  siteUrl: string;
  platform: string | null;
  platformHandle: string | null;
  current: PropertyTotals | null;
  previous: PropertyTotals | null;
  error: string | null;
};

/** Day-by-day rows for every property between two dates, one entry each, with
 *  the ones that couldn't be read left out. Feeds the month-on-month table. */
async function dailyAcross(projectId: string, start: string, end: string) {
  const properties = await listProperties(projectId);
  const loaded = await Promise.all(
    properties.map(async (property) => {
      try {
        return {
          id: property.id,
          kind: property.kind,
          siteUrl: property.siteUrl,
          platform: property.platform,
          platformHandle: property.platformHandle,
          rows: await dailyRows(property, start, end),
        };
      } catch (error) {
        console.error("Monthly GSC read failed", property.siteUrl, error);
        return null;
      }
    }),
  );
  return {
    total: properties.length,
    properties: loaded.flatMap((item) => (item ? [item] : [])),
  };
}

/** Last `days` days (ending three days ago, when Search Console data settles)
 *  against the same length before it, for every property on the project. */
async function getCombined(input: { projectId: string; days: number }) {
  const properties = await listProperties(input.projectId);
  const end = Date.now() - 3 * DAY_MS;
  const currentStart = end - (input.days - 1) * DAY_MS;
  const previousEnd = currentStart - DAY_MS;
  const previousStart = previousEnd - (input.days - 1) * DAY_MS;
  const range = {
    currentStart: isoDate(currentStart),
    currentEnd: isoDate(end),
    previousStart: isoDate(previousStart),
    previousEnd: isoDate(previousEnd),
  };

  const loaded = await Promise.all(
    properties.map(async (property) => {
      try {
        const [current, previous] = await Promise.all([
          dailyRows(property, range.currentStart, range.currentEnd),
          dailyRows(property, range.previousStart, range.previousEnd),
        ]);
        return { property, current, previous, error: null };
      } catch (error) {
        console.error("Combined GSC read failed", property.siteUrl, error);
        return {
          property,
          current: [] as DailyRow[],
          previous: [] as DailyRow[],
          error: "Search Console could not be read for this property.",
        };
      }
    }),
  );

  const perProperty: PropertyResult[] = loaded.map((item) => ({
    id: item.property.id,
    kind: item.property.kind,
    siteUrl: item.property.siteUrl,
    platform: item.property.platform,
    platformHandle: item.property.platformHandle,
    current: item.error ? null : totalsFromDaily(item.current),
    previous: item.error ? null : totalsFromDaily(item.previous),
    error: item.error,
  }));
  const ok = loaded.filter((item) => !item.error);
  return {
    range,
    properties: perProperty,
    combined: {
      current: combineTotals(
        perProperty.flatMap((item) => (item.current ? [item.current] : [])),
      ),
      previous: combineTotals(
        perProperty.flatMap((item) => (item.previous ? [item.previous] : [])),
      ),
    },
    daily: mergeDaily(ok.map((item) => item.current)),
  };
}

/** Last 28 days of one search term (and anything containing it) on every
 *  property of the project: the site, plus YouTube or Instagram properties. */
async function queryAcross(projectId: string, keyword: string) {
  const properties = await listProperties(projectId);
  const end = isoDate(Date.now() - 3 * DAY_MS);
  const start = isoDate(Date.now() - 30 * DAY_MS);
  return Promise.all(
    properties.map(async (property) => {
      try {
        const client = createGscClient({
          userId: property.connectedByUserId,
          gscAccountId: property.gscAccountId ?? undefined,
        });
        const rows = await client.querySearchAnalytics(property.siteUrl, {
          startDate: start,
          endDate: end,
          dimensions: ["query"],
          dimensionFilterGroups: [
            {
              groupType: "and",
              filters: [
                {
                  dimension: "query",
                  operator: "contains",
                  expression: keyword,
                },
              ],
            },
          ],
          rowLimit: 250,
          dataState: "final",
        });
        const totals = totalsFromDaily(
          rows.map((row) => ({
            date: "",
            clicks: row.clicks,
            impressions: row.impressions,
            position: row.position ?? 0,
          })),
        );
        return { property, totals, error: null as string | null };
      } catch {
        return {
          property,
          totals: null,
          error: "Search Console could not be read for this property.",
        };
      }
    }),
  );
}

export const GscPropertiesService = {
  queryAcross,
  listProperties,
  addProperty,
  syncExtras,
  removeProperty,
  getCombined,
  dailyAcross,
};
