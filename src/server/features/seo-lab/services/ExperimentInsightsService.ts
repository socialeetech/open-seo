import { sort } from "remeda";
import { runPageReports } from "@/server/features/ga4/services/Ga4PageBatch";
import { pagesFilter } from "@/server/features/ga4/services/Ga4PageFilters";
import { HistoryRepository } from "@/server/features/seo-lab/repositories/HistoryRepository";
import { SeoLabRepository } from "@/server/features/seo-lab/repositories/SeoLabRepository";
import { ensureSource } from "@/server/features/seo-lab/services/ExperimentData";
import { lastSettledDay } from "@/server/features/seo-lab/services/HistoryService";
import { normalizePageUrl } from "@/server/features/seo-lab/services/experimentReadout";
import { suggestControls, type PageSize } from "@/shared/experiments/controls";
import {
  conversionOpportunities,
  type PageStat,
} from "@/shared/experiments/opportunities";
import { prePostLift } from "@/shared/experiments/stats";
import {
  addDays,
  afterRange,
  baselineRange,
} from "@/shared/experiments/windows";
import { AppError } from "@/server/lib/errors";

const WINDOW = 28;

const asNumber = (value: unknown) => Number(value ?? 0);

/** Pages that look like the test pages and that nobody has edited lately. */
async function controlsFor(projectId: string, testUrls: string[]) {
  const last = lastSettledDay();
  const range = { start: addDays(last, -(WINDOW - 1)), end: last };
  await Promise.all([
    ensureSource(projectId, "gsc", range, 1),
    ensureSource(projectId, "ga4", range, 1),
  ]);
  const [ga4, gsc, changes] = await Promise.all([
    HistoryRepository.ga4PageTotals(projectId, range.start, range.end),
    HistoryRepository.gscPageTotals(projectId, range.start, range.end),
    SeoLabRepository.listChanges(projectId),
  ]);
  const sizes = new Map<string, PageSize>();
  for (const row of gsc) {
    sizes.set(row.page, {
      page: row.page,
      impressions: asNumber(row.impressions),
      sessions: 0,
    });
  }
  for (const row of ga4) {
    const found = sizes.get(row.page) ?? {
      page: row.page,
      impressions: 0,
      sessions: 0,
    };
    found.sessions = asNumber(row.sessions);
    sizes.set(row.page, found);
  }
  const recent = addDays(last, -60);
  const changedKeys = new Set(
    changes
      .filter((c) => c.url !== null && c.changeDate >= recent)
      .map((c) => normalizePageUrl(c.url ?? "")),
  );
  const keys = suggestControls({
    testKeys: testUrls.map(normalizePageUrl),
    pages: [...sizes.values()],
    changedKeys,
  });
  return { urls: keys.map((key) => `https://${key}`) };
}

/** Pages where a test is most likely to pay: real traffic, fewer key events
 *  per visit than the site's typical page. */
async function opportunitiesFor(projectId: string) {
  const last = lastSettledDay();
  const range = { start: addDays(last, -(WINDOW - 1)), end: last };
  const ga4 = await ensureSource(projectId, "ga4", range, 2);
  if (!ga4.covered) {
    return {
      ready: false as const,
      reason:
        ga4.error ??
        "Analytics history is still filling. Check back in a few minutes.",
    };
  }
  await ensureSource(projectId, "gsc", range, 1);
  const [ga4Rows, gscRows, experiments] = await Promise.all([
    HistoryRepository.ga4PageTotals(projectId, range.start, range.end),
    HistoryRepository.gscPageTotals(projectId, range.start, range.end),
    SeoLabRepository.listExperiments(projectId),
  ]);
  const gscByPage = new Map(gscRows.map((r) => [r.page, r]));
  const pages: PageStat[] = ga4Rows.map((row) => {
    const search = gscByPage.get(row.page);
    const impressions = asNumber(search?.impressions);
    return {
      page: row.page,
      sessions: asNumber(row.sessions),
      engaged: asNumber(row.engaged),
      keyEvents: asNumber(row.keyEvents),
      seconds: asNumber(row.seconds),
      impressions,
      clicks: asNumber(search?.clicks),
      position:
        impressions > 0 ? asNumber(search?.positionWeight) / impressions : null,
    };
  });
  const testedKeys = new Set(
    experiments.flatMap((e) => e.testUrls.map(normalizePageUrl)),
  );
  const result = conversionOpportunities({
    pages,
    days: WINDOW,
    testedKeys,
  });
  return {
    ready: true as const,
    days: WINDOW,
    benchmark: result.benchmark,
    items: result.items.map((item) => ({
      ...item,
      url: `https://${item.page}`,
    })),
  };
}

type Slice = { sessions: number; engaged: number; keyEvents: number };
const emptySlice = (): Slice => ({ sessions: 0, engaged: 0, keyEvents: 0 });

/** The test pages' before and after numbers split by device and by channel.
 *  Read live from Analytics. Test pages only: a mix shift (more paid visits,
 *  say) is the usual hidden reason a lift is not what it looks like. */
async function segmentsFor(projectId: string, experimentId: string) {
  const experiment = await SeoLabRepository.getExperiment(
    projectId,
    experimentId,
  );
  if (!experiment) throw new AppError("NOT_FOUND", "Experiment not found.");
  if (!experiment.startDate) {
    throw new AppError("VALIDATION_ERROR", "Start the experiment first.");
  }
  const after = afterRange({
    startDate: experiment.startDate,
    windowDays: experiment.windowDays,
    lastDataDay: lastSettledDay(),
  });
  if (!after) return { ready: false as const, reason: "No settled days yet." };
  const before = baselineRange(experiment.startDate, experiment.windowDays);
  const filter = pagesFilter("landingPage", experiment.testUrls);
  const specs = (["deviceCategory", "sessionDefaultChannelGroup"] as const).map(
    (dimension) => ({
      dimensions: [dimension],
      metrics: ["sessions", "engagedSessions", "keyEvents"],
      dimensionFilter: filter,
      orderMetric: "sessions",
      limit: 20,
    }),
  );
  const [pre, post] = await Promise.all([
    runPageReports(projectId, before, specs),
    runPageReports(projectId, { start: after.start, end: after.end }, specs),
  ]);
  const view = (index: number, field: string) => {
    const names = new Map<string, { before: Slice; after: Slice }>();
    const fill = (rows: unknown, side: "before" | "after") => {
      if (!Array.isArray(rows)) return;
      for (const row of rows) {
        if (typeof row !== "object" || row === null) continue;
        const name = String(Reflect.get(row, field) ?? "(not set)");
        const entry = names.get(name) ?? {
          before: emptySlice(),
          after: emptySlice(),
        };
        const slice = entry[side];
        slice.sessions += asNumber(Reflect.get(row, "sessions"));
        slice.engaged += asNumber(Reflect.get(row, "engagedSessions"));
        slice.keyEvents += asNumber(Reflect.get(row, "keyEvents"));
        names.set(name, entry);
      }
    };
    const a = pre.results[index];
    const b = post.results[index];
    fill(a?.ok ? a.rows : null, "before");
    fill(b?.ok ? b.rows : null, "after");
    const rows = [...names.entries()].map(([name, v]) => {
      const enough = v.before.sessions >= 30 && v.after.sessions >= 30;
      const conv = enough
        ? prePostLift(
            { x: v.before.keyEvents, n: v.before.sessions },
            { x: v.after.keyEvents, n: v.after.sessions },
            true,
          )
        : null;
      return {
        name,
        before: v.before,
        after: v.after,
        conversionLift: conv ? conv.lift : null,
        conversionLow: conv ? conv.low : null,
        conversionHigh: conv ? conv.high : null,
      };
    });
    return sort(rows, (x, y) => y.after.sessions - x.after.sessions);
  };
  return {
    ready: true as const,
    before,
    after: { start: after.start, end: after.end },
    devices: view(0, "deviceCategory"),
    channels: view(1, "sessionDefaultChannelGroup"),
  };
}

export const ExperimentInsightsService = {
  controlsFor,
  opportunitiesFor,
  segmentsFor,
};
