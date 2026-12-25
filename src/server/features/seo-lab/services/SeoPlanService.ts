import { GscService } from "@/server/features/gsc/services/GscService";
import { resolveDateRange } from "@/server/features/gsc/searchAnalytics";
import { KeywordDemandRepository } from "@/server/features/seo-lab/repositories/KeywordDemandRepository";
import { SeoPlanRepository } from "@/server/features/seo-lab/repositories/SeoPlanRepository";
import { settle } from "@/server/features/seo-lab/services/PageInsightsService";
import { toRows } from "@/shared/seo-plan/aggregate";
import { measure } from "@/shared/seo-tasks/impact";
import type { GscTuple, PlanSettings } from "@/shared/seo-plan/types";

// The Action plan reads two windows of Search Console data (the last 28 days
// and the 28 before) and hands them to the browser as compact rows. Scoring,
// overlap and decay run there, so the Worker only fetches and forwards.
const ROW_LIMIT = 5000;
const WINDOW_DAYS = 28;
const DAY = 24 * 60 * 60 * 1000;

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function windows() {
  const current = resolveDateRange({ dateRange: "last_28_days" });
  const end = new Date(`${current.startDate}T00:00:00Z`);
  const previousEnd = new Date(end.getTime() - DAY);
  const previousStart = new Date(
    previousEnd.getTime() - (WINDOW_DAYS - 1) * DAY,
  );
  return {
    current,
    previous: {
      startDate: isoDay(previousStart),
      endDate: isoDay(previousEnd),
    },
  };
}

function toTuples(
  rows: Array<{
    keys?: string[];
    clicks: number;
    impressions: number;
    position?: number;
  }>,
): GscTuple[] {
  const out: GscTuple[] = [];
  for (const row of rows) {
    const [query, page] = row.keys ?? [];
    if (!query || !page) continue;
    out.push([
      query,
      page,
      row.clicks,
      row.impressions,
      Math.round((row.position ?? 0) * 10) / 10,
    ]);
  }
  return out;
}

const read = (projectId: string, w: { startDate: string; endDate: string }) =>
  settle(() =>
    GscService.getPerformance({
      projectId,
      dimensions: ["query", "page"],
      startDate: w.startDate,
      endDate: w.endDate,
      rowLimit: ROW_LIMIT,
      dataState: "final",
    }),
  );

/** A page's numbers for the last 28 days, read the way the Action plan reads
 *  them. Null when Search Console can't be read. */
async function measurePage(
  projectId: string,
  url: string,
  query: string | null,
) {
  const { current } = windows();
  const now = await read(projectId, current);
  if (!now.value) return null;
  return measure(toRows(toTuples(now.value.rows)), url, query, {
    start: current.startDate,
    end: current.endDate,
  });
}

async function getData(projectId: string) {
  const range = windows();
  const [now, before, demand, settings] = await Promise.all([
    read(projectId, range.current),
    read(projectId, range.previous),
    KeywordDemandRepository.listWithVolume(projectId),
    SeoPlanRepository.getSettings(projectId),
  ]);
  const current = now.value ? toTuples(now.value.rows) : [];
  return {
    gsc: {
      status: now.status,
      siteUrl: now.value?.siteUrl ?? null,
      current,
      previous: before.value ? toTuples(before.value.rows) : [],
      ranges: range,
      capped: current.length >= ROW_LIMIT,
    },
    demand: demand.map((d) => ({
      keyword: d.keyword,
      volume: d.volume ?? 0,
      difficulty: d.difficulty,
      intent: d.intent,
    })),
    settings,
  };
}

async function saveSettings(projectId: string, settings: PlanSettings) {
  await SeoPlanRepository.saveSettings(projectId, settings);
  return settings;
}

export const SeoPlanService = { getData, measurePage, saveSettings };
