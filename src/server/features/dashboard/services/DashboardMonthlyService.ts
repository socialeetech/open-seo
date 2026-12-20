import { ChannelRepository } from "@/server/features/channels/repositories/ChannelRepository";
import { BingService } from "@/server/features/bing/BingService";
import { GscPropertiesService } from "@/server/features/gsc/services/GscPropertiesService";
import {
  readDailySeries,
  readKeyEvents,
} from "@/server/features/growth/services/dailySeries";
import { LocalTotalsService } from "@/server/features/local-seo/services/LocalTotalsService";
import {
  countRow,
  positionRow,
  type MonthlyRow,
} from "@/shared/dashboard/monthly";
import { addDays, type DayPoint } from "@/shared/growth/growth";

// The month-on-month rows, read in two halves so each stays inside a Worker's
// outbound-call budget: Search Console (every property on the project), and
// everything else (Analytics, Bing, Business Profiles, channels). Rows of one
// family (clicks on each property, plus Bing) are added up by the client.

const today = () => new Date().toISOString().slice(0, 10);

function monthsBack(day: string, months: number): string {
  const d = new Date(`${day.slice(0, 7)}-01T00:00:00.000Z`);
  d.setUTCMonth(d.getUTCMonth() - (months - 1));
  return d.toISOString().slice(0, 10);
}

function propertyName(item: {
  siteUrl: string;
  platform: string | null;
  platformHandle: string | null;
}): string {
  if (item.platform) {
    const name = item.platform[0]?.toUpperCase() + item.platform.slice(1);
    return item.platformHandle ? `${name} ${item.platformHandle}` : name;
  }
  return item.siteUrl.replace(/^sc-domain:/, "").replace(/^https?:\/\//, "");
}

const toPoints = (map: Map<string, number>): DayPoint[] =>
  [...map].map(([date, value]) => ({ date, value }));

const keep = (row: MonthlyRow | null): MonthlyRow[] => (row ? [row] : []);

async function search(projectId: string, months: number) {
  const day = today();
  const { total, properties } = await GscPropertiesService.dailyAcross(
    projectId,
    monthsBack(day, months),
    addDays(day, -3),
  );
  const rows: MonthlyRow[] = [];
  let primaryDone = false;
  for (const property of properties) {
    const scope = propertyName(property);
    const meta = { group: "search" as const, source: "Search Console", scope };
    rows.push(
      ...keep(
        countRow(
          {
            ...meta,
            id: `gsc-${property.id}-clicks`,
            label: "Clicks",
            family: "search-clicks",
          },
          property.rows.map((r) => ({ date: r.date, value: r.clicks })),
          day,
          months,
        ),
      ),
      ...keep(
        countRow(
          {
            ...meta,
            id: `gsc-${property.id}-impressions`,
            label: "Impressions",
            family: "search-impressions",
          },
          property.rows.map((r) => ({ date: r.date, value: r.impressions })),
          day,
          months,
        ),
      ),
    );
    // An average can't be added across properties, so only the first
    // (the main website) feeds the consolidated position.
    if (!primaryDone) {
      primaryDone = true;
      rows.push(
        ...keep(
          positionRow(
            {
              ...meta,
              id: `gsc-${property.id}-position`,
              label: "Average position",
              family: "position",
            },
            property.rows.map((r) => ({
              date: r.date,
              impressions: r.impressions,
              position: r.position,
            })),
            day,
            months,
          ),
        ),
      );
    }
  }
  return {
    today: day,
    months,
    rows,
    propertiesRead: properties.length,
    propertiesTotal: total,
  };
}

async function channelRows(projectId: string, day: string, months: number) {
  const metrics = await ChannelRepository.metrics(projectId);
  if (metrics.length === 0) return [] as MonthlyRow[];
  const views = new Map<string, number>();
  const clicks = new Map<string, number>();
  for (const m of metrics) {
    const month = `${m.month.slice(0, 7)}-01`;
    views.set(month, (views.get(month) ?? 0) + (m.views ?? 0));
    clicks.set(month, (clicks.get(month) ?? 0) + (m.clicks ?? 0));
  }
  const meta = { group: "channels" as const, source: "Typed in by the team" };
  return [
    ...keep(
      countRow(
        {
          ...meta,
          id: "channel-views",
          label: "Views from other channels",
          family: "channel-views",
        },
        toPoints(views),
        day,
        months,
      ),
    ),
    ...keep(
      countRow(
        {
          ...meta,
          id: "channel-clicks",
          label: "Clicks from other channels",
          family: "channel-clicks",
        },
        toPoints(clicks),
        day,
        months,
      ),
    ),
  ];
}

async function everythingElse(projectId: string, months: number) {
  const day = today();
  const start = monthsBack(day, months);
  const [series, keyEvents, bing, local, channels] = await Promise.all([
    readDailySeries(projectId, start, addDays(day, -1)),
    readKeyEvents(projectId, start, addDays(day, -1)),
    BingService.getDaily(projectId).catch(() => null),
    LocalTotalsService.getDaily(projectId, start, addDays(day, -3)).catch(
      () => null,
    ),
    channelRows(projectId, day, months).catch(() => [] as MonthlyRow[]),
  ]);
  const ga4 = { group: "site" as const, source: "Google Analytics" };
  const build = (
    meta: Pick<
      MonthlyRow,
      "id" | "label" | "group" | "source" | "scope" | "family"
    >,
    points: DayPoint[] | null,
  ) => keep(countRow(meta, points, day, months));
  const rows: MonthlyRow[] = [
    ...build(
      {
        ...ga4,
        id: "ga4-visits",
        label: "Website visits (all sources)",
        family: "visits",
      },
      series.website_visits,
    ),
    ...build(
      {
        ...ga4,
        id: "ga4-organic",
        label: "Organic visitors",
        family: "organic",
      },
      series.organic_visitors,
    ),
    ...build(
      { ...ga4, id: "ga4-keyevents", label: "Key events", family: "keyevents" },
      keyEvents,
    ),
    ...build(
      {
        group: "ai",
        source: "Google Analytics",
        id: "ai-visits",
        label: "Visits from AI assistants",
        family: "ai-visits",
      },
      series.ai_visits,
    ),
  ];
  if (bing) {
    const meta = {
      group: "search" as const,
      source: "Bing Webmaster",
      scope: "Bing",
    };
    rows.push(
      ...build(
        {
          ...meta,
          id: "bing-clicks",
          label: "Clicks",
          family: "search-clicks",
        },
        bing.map((p) => ({ date: p.date, value: p.clicks })),
      ),
      ...build(
        {
          ...meta,
          id: "bing-impressions",
          label: "Impressions",
          family: "search-impressions",
        },
        bing.map((p) => ({ date: p.date, value: p.impressions })),
      ),
    );
  }
  if (local) {
    const meta = {
      group: "local" as const,
      source: "Google Business Profiles",
      scope: "All profiles together",
    };
    rows.push(
      ...build(
        {
          ...meta,
          id: "gbp-views",
          label: "Views on Search and Maps",
          family: "gbp-views",
        },
        local.views,
      ),
      ...build(
        { ...meta, id: "gbp-calls", label: "Calls", family: "gbp-calls" },
        local.calls,
      ),
      ...build(
        { ...meta, id: "gbp-web", label: "Website clicks", family: "gbp-web" },
        local.websiteClicks,
      ),
      ...build(
        {
          ...meta,
          id: "gbp-directions",
          label: "Direction requests",
          family: "gbp-directions",
        },
        local.directions,
      ),
    );
  }
  rows.push(...channels);
  return { today: day, months, rows };
}

export const DashboardMonthlyService = { search, everythingElse };
