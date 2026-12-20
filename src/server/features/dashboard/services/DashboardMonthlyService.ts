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

// The month-on-month table, read in two halves so each stays inside a Worker's
// outbound-call budget: Search Console (every property on the project), and
// everything else (Analytics, Bing, Business Profiles, channels).

const MONTHS = 4;

const today = () => new Date().toISOString().slice(0, 10);

function monthsBack(day: string): string {
  const d = new Date(`${day.slice(0, 7)}-01T00:00:00.000Z`);
  d.setUTCMonth(d.getUTCMonth() - (MONTHS - 1));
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

async function search(projectId: string) {
  const day = today();
  const { total, properties } = await GscPropertiesService.dailyAcross(
    projectId,
    monthsBack(day),
    addDays(day, -3),
  );
  const rows: MonthlyRow[] = [];
  const merged = new Map<string, { clicks: number; impressions: number }>();
  for (const property of properties) {
    for (const r of property.rows) {
      const held = merged.get(r.date) ?? { clicks: 0, impressions: 0 };
      held.clicks += r.clicks;
      held.impressions += r.impressions;
      merged.set(r.date, held);
    }
  }
  if (properties.length > 1) {
    const clicks: DayPoint[] = [];
    const impressions: DayPoint[] = [];
    for (const [date, v] of merged) {
      clicks.push({ date, value: v.clicks });
      impressions.push({ date, value: v.impressions });
    }
    const scope = "All properties together";
    const meta = { group: "search" as const, source: "Search Console", scope };
    rows.push(
      ...keep(
        countRow(
          { ...meta, id: "gsc-all-clicks", label: "Clicks" },
          clicks,
          day,
        ),
      ),
      ...keep(
        countRow(
          { ...meta, id: "gsc-all-impressions", label: "Impressions" },
          impressions,
          day,
        ),
      ),
    );
  }
  for (const property of properties) {
    const scope = propertyName(property);
    const meta = { group: "search" as const, source: "Search Console", scope };
    rows.push(
      ...keep(
        countRow(
          { ...meta, id: `gsc-${property.id}-clicks`, label: "Clicks" },
          property.rows.map((r) => ({ date: r.date, value: r.clicks })),
          day,
        ),
      ),
      ...keep(
        countRow(
          {
            ...meta,
            id: `gsc-${property.id}-impressions`,
            label: "Impressions",
          },
          property.rows.map((r) => ({ date: r.date, value: r.impressions })),
          day,
        ),
      ),
      ...keep(
        positionRow(
          {
            ...meta,
            id: `gsc-${property.id}-position`,
            label: "Average position",
          },
          property.rows.map((r) => ({
            date: r.date,
            impressions: r.impressions,
            position: r.position,
          })),
          day,
        ),
      ),
    );
  }
  return {
    today: day,
    rows,
    propertiesRead: properties.length,
    propertiesTotal: total,
  };
}

async function channelRows(projectId: string, day: string) {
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
        { ...meta, id: "channel-views", label: "Views from other channels" },
        toPoints(views),
        day,
      ),
    ),
    ...keep(
      countRow(
        { ...meta, id: "channel-clicks", label: "Clicks from other channels" },
        toPoints(clicks),
        day,
      ),
    ),
  ];
}

async function everythingElse(projectId: string) {
  const day = today();
  const start = monthsBack(day);
  const [series, keyEvents, bing, local, channels] = await Promise.all([
    readDailySeries(projectId, start, addDays(day, -1)),
    readKeyEvents(projectId, start, addDays(day, -1)),
    BingService.getDaily(projectId).catch(() => null),
    LocalTotalsService.getDaily(projectId, start, addDays(day, -3)).catch(
      () => null,
    ),
    channelRows(projectId, day).catch(() => [] as MonthlyRow[]),
  ]);
  const ga4 = { group: "site" as const, source: "Google Analytics" };
  const rows: MonthlyRow[] = [
    ...keep(
      countRow(
        { ...ga4, id: "ga4-visits", label: "Website visits (all sources)" },
        series.website_visits,
        day,
      ),
    ),
    ...keep(
      countRow(
        { ...ga4, id: "ga4-organic", label: "Organic visitors" },
        series.organic_visitors,
        day,
      ),
    ),
    ...keep(
      countRow(
        { ...ga4, id: "ga4-keyevents", label: "Key events (leads, sales)" },
        keyEvents,
        day,
      ),
    ),
    ...keep(
      countRow(
        {
          group: "ai",
          source: "Google Analytics",
          id: "ai-visits",
          label: "Visits from AI assistants",
        },
        series.ai_visits,
        day,
      ),
    ),
  ];
  if (bing) {
    const meta = {
      group: "search" as const,
      source: "Bing Webmaster",
      scope: "Bing",
    };
    rows.push(
      ...keep(
        countRow(
          { ...meta, id: "bing-clicks", label: "Clicks" },
          bing.map((p) => ({ date: p.date, value: p.clicks })),
          day,
        ),
      ),
      ...keep(
        countRow(
          { ...meta, id: "bing-impressions", label: "Impressions" },
          bing.map((p) => ({ date: p.date, value: p.impressions })),
          day,
        ),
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
      ...keep(
        countRow(
          { ...meta, id: "gbp-views", label: "Views on Search and Maps" },
          local.views,
          day,
        ),
      ),
      ...keep(
        countRow(
          { ...meta, id: "gbp-calls", label: "Calls" },
          local.calls,
          day,
        ),
      ),
      ...keep(
        countRow(
          { ...meta, id: "gbp-web", label: "Website clicks" },
          local.websiteClicks,
          day,
        ),
      ),
      ...keep(
        countRow(
          { ...meta, id: "gbp-directions", label: "Direction requests" },
          local.directions,
          day,
        ),
      ),
    );
  }
  rows.push(...channels);
  return { today: day, rows };
}

export const DashboardMonthlyService = { search, everythingElse };
