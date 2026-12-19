import { SeoLabRepository } from "@/server/features/seo-lab/repositories/SeoLabRepository";
import { HistoryRepository } from "@/server/features/seo-lab/repositories/HistoryRepository";
import {
  ensureSource,
  loadGroup,
  parseBaseline,
  toKeys,
  type Baseline,
} from "@/server/features/seo-lab/services/ExperimentData";
import { lastSettledDay } from "@/server/features/seo-lab/services/HistoryService";
import { normalizePageUrl } from "@/server/features/seo-lab/services/experimentReadout";
import { ledgerEntry } from "@/shared/experiments/ledger";
import {
  halves,
  measure,
  totalsIn,
  type Effect,
  type HalfSplit,
  type MeasureMetric,
} from "@/shared/experiments/readout";
import {
  decide,
  METRIC_LABELS,
  type Verdict,
} from "@/shared/experiments/verdict";
import {
  addDays,
  afterRange,
  baselineRange,
  placeboPairs,
  type DayRange,
} from "@/shared/experiments/windows";
import type { ExperimentMetric } from "@/types/schemas/seoLab";

type StoredExperiment = NonNullable<
  Awaited<ReturnType<typeof SeoLabRepository.getExperiment>>
>;

export type ReadoutPayload =
  | { ready: false; reason: string; takenAt: string }
  | {
      ready: true;
      takenAt: string;
      metric: ExperimentMetric;
      startDate: string;
      windowDays: number;
      windows: {
        before: DayRange;
        after: DayRange;
        afterDays: number;
        complete: boolean;
      };
      coverage: {
        gsc: boolean;
        ga4: boolean;
        placebos: number;
        errors: string[];
      };
      primary: Effect;
      guardrails: Effect[];
      halves: HalfSplit | null;
      verdict: Verdict;
      pages: {
        test: { total: number; withData: number };
        control: { total: number; withData: number };
      };
      overlappingChanges: Array<{
        changeDate: string;
        summary: string;
        url: string | null;
      }>;
      baseline: { frozenOn: string; drifted: boolean } | null;
      ledger: string;
    };

const PLACEBO_WINDOWS = 3;

const usesGa4 = (metric: ExperimentMetric) =>
  metric === "conversion_rate" || metric === "engagement_rate";

function notReady(reason: string): ReadoutPayload {
  return { ready: false, reason, takenAt: new Date().toISOString() };
}

function drifted(frozen: Baseline | null, live: Effect): boolean {
  if (!frozen) return false;
  const pairs: Array<[number, number]> = [
    [frozen.test.sessions, live.test.before.sessions],
    [frozen.test.impressions, live.test.before.impressions],
    [frozen.test.clicks, live.test.before.clicks],
    [frozen.test.keyEvents, live.test.before.keyEvents],
  ];
  return pairs.some(
    ([a, b]) => Math.abs(a - b) > 5 && Math.abs(a - b) > 0.03 * Math.max(a, 1),
  );
}

/** Test pages against control pages, over the frozen before window and the
 *  after window, judged against the target set beforehand. */
export async function runReadout(
  experiment: StoredExperiment,
): Promise<ReadoutPayload> {
  const { projectId, startDate, metric } = experiment;
  if (!startDate) return notReady("The clock has not started.");
  const after = afterRange({
    startDate,
    windowDays: experiment.windowDays,
    lastDataDay: lastSettledDay(),
  });
  if (!after) {
    return notReady(
      "No settled data after the start date yet. Search Console runs about three days behind.",
    );
  }
  const before = baselineRange(startDate, experiment.windowDays);
  const pairsAll = placeboPairs(
    startDate,
    experiment.windowDays,
    PLACEBO_WINDOWS,
  );
  const deepest = pairsAll[pairsAll.length - 1]?.before.start ?? before.start;
  const need: DayRange = { start: before.start, end: after.end };

  const [gscEns, ga4Ens] = await Promise.all([
    ensureSource(projectId, "gsc", need),
    ensureSource(projectId, "ga4", need),
  ]);
  const errors = [gscEns.error, ga4Ens.error].filter(
    (e): e is string => e !== null,
  );
  // Earlier quiet stretches are a bonus: take what fits without stalling.
  await Promise.all([
    gscEns.covered
      ? ensureSource(projectId, "gsc", { start: deepest, end: before.start }, 2)
      : null,
    ga4Ens.covered
      ? ensureSource(projectId, "ga4", { start: deepest, end: before.start }, 2)
      : null,
  ]);
  const flags = { gsc: gscEns.covered, ga4: ga4Ens.covered };
  const primarySource = usesGa4(metric) ? "ga4" : "gsc";
  if (!flags[primarySource]) {
    return notReady(
      primarySource === "ga4"
        ? "Google Analytics history is not ready yet (or Analytics is not connected). It fills a stretch every few minutes."
        : "Search Console history is not ready yet. It fills a stretch every few minutes.",
    );
  }
  const state = await HistoryRepository.getState(projectId, primarySource);
  const oldest = state?.oldestDay ?? null;
  const placeboList = pairsAll.filter(
    (pair) => oldest !== null && oldest <= pair.before.start,
  );

  const range: DayRange = { start: deepest, end: after.end };
  const testKeys = toKeys(experiment.testUrls);
  const controlKeys = toKeys(experiment.controlUrls);
  const [test, controlRaw] = await Promise.all([
    loadGroup(projectId, testKeys, range, flags),
    controlKeys.length > 0
      ? loadGroup(projectId, controlKeys, range, flags)
      : Promise.resolve(null),
  ]);
  const controlPages =
    primarySource === "ga4" ? controlRaw?.ga4Pages : controlRaw?.gscPages;
  const control =
    controlRaw && (controlPages?.size ?? 0) > 0 ? controlRaw.series : null;

  const read = (m: MeasureMetric) =>
    measure({
      metric: m,
      test: test.series,
      control,
      before,
      after,
      placebos: placeboList,
    });
  const primary = read(metric);
  const guardrails: Effect[] = [];
  if (flags.gsc && metric !== "clicks") guardrails.push(read("clicks"));
  if (flags.ga4 && metric !== "engagement_rate") {
    guardrails.push(read("engagement_rate"));
  }
  if (flags.ga4 && metric !== "conversion_rate")
    guardrails.push(read("sessions"));

  const changes = await SeoLabRepository.listChanges(projectId);
  const tested = new Set(testKeys);
  const compared = new Set([...testKeys, ...controlKeys]);
  const relevant = changes.filter((c) => {
    if (c.changeDate < before.start || c.changeDate > after.end) return false;
    if (c.url === null) return true;
    const key = normalizePageUrl(c.url);
    if (!compared.has(key)) return false;
    // The edit being tested is logged around the start date on a test page.
    const isTheTest =
      tested.has(key) &&
      c.changeDate >= addDays(startDate, -1) &&
      c.changeDate <= addDays(startDate, 1);
    return !isTheTest;
  });
  const frozen = parseBaseline(experiment.baselineJson);
  const drift = drifted(frozen, primary);
  const split = halves({
    metric,
    test: test.series,
    control,
    before,
    after,
  });
  const testPageSet = primarySource === "ga4" ? test.ga4Pages : test.gscPages;
  const verdict = decide({
    metric,
    primary,
    guardrails,
    windowDays: experiment.windowDays,
    afterDays: after.days,
    complete: after.complete,
    targetEffect: experiment.targetEffect,
    controlPagesWithData: controlPages?.size ?? 0,
    testPagesWithData: testPageSet.size,
    testPageCount: testKeys.length,
    confounds: {
      pages: relevant.filter((c) => c.url !== null).length,
      siteWide: relevant.filter((c) => c.url === null).length,
    },
    halves: split,
    baselineCovered: totalsIn(test.series, before).days > 0,
    valuePerConversion: experiment.valuePerConversion,
  });
  if (!frozen) {
    verdict.caveats.push(
      "No frozen baseline was captured when the clock started, so the before numbers come from stored history.",
    );
  } else if (drift) {
    verdict.caveats.push(
      "The before numbers have shifted since they were frozen (Google restated them), so treat small differences with care.",
    );
  }
  return {
    ready: true,
    takenAt: new Date().toISOString(),
    metric,
    startDate,
    windowDays: experiment.windowDays,
    windows: {
      before,
      after: { start: after.start, end: after.end },
      afterDays: after.days,
      complete: after.complete,
    },
    coverage: {
      gsc: flags.gsc,
      ga4: flags.ga4,
      placebos: placeboList.length,
      errors,
    },
    primary,
    guardrails,
    halves: split,
    verdict,
    pages: {
      test: { total: testKeys.length, withData: testPageSet.size },
      control: { total: controlKeys.length, withData: controlPages?.size ?? 0 },
    },
    overlappingChanges: relevant.map((c) => ({
      changeDate: c.changeDate,
      summary: c.summary,
      url: c.url,
    })),
    baseline: frozen
      ? { frozenOn: frozen.capturedAt.slice(0, 10), drifted: drift }
      : null,
    ledger: ledgerEntry({
      code: experiment.code,
      hypothesis: experiment.hypothesis,
      change: experiment.change,
      metricLabel: METRIC_LABELS[metric],
      decisionRule: experiment.decisionRule,
      startDate,
      windowDays: experiment.windowDays,
      testPages: experiment.testUrls,
      controlPages: experiment.controlUrls,
      verdict,
      concludedOn: new Date().toISOString().slice(0, 10),
    }),
  };
}

export type ReadoutSummary = {
  kind: string;
  tone: string;
  headline: string;
  takenAt: string;
} | null;

/** The one-line state of the latest stored reading, for the experiment list. */
export function summariseStored(json: string | null): ReadoutSummary {
  if (!json) return null;
  try {
    const value: unknown = JSON.parse(json);
    if (
      typeof value === "object" &&
      value !== null &&
      "ready" in value &&
      value.ready === true &&
      "verdict" in value &&
      typeof value.verdict === "object" &&
      value.verdict !== null &&
      "kind" in value.verdict &&
      "tone" in value.verdict &&
      "headline" in value.verdict &&
      "takenAt" in value &&
      typeof value.verdict.kind === "string" &&
      typeof value.verdict.tone === "string" &&
      typeof value.verdict.headline === "string" &&
      typeof value.takenAt === "string"
    ) {
      return {
        kind: value.verdict.kind,
        tone: value.verdict.tone,
        headline: value.verdict.headline,
        takenAt: value.takenAt,
      };
    }
  } catch {
    return null;
  }
  return null;
}
