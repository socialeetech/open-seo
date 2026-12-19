import { HistoryRepository } from "@/server/features/seo-lab/repositories/HistoryRepository";
import { WordpressRepository } from "@/server/features/seo-lab/repositories/WordpressRepository";
import { normalizePageUrl } from "@/server/features/seo-lab/services/experimentReadout";
import { HistoryService } from "@/server/features/seo-lab/services/HistoryService";
import {
  totalsIn,
  type DayNumbers,
  type Totals,
} from "@/shared/experiments/readout";
import type { DayRange } from "@/shared/experiments/windows";

// Reads the stored daily history for a group of pages and shapes it for the
// readout maths.

export function toKeys(urls: string[]): string[] {
  return [...new Set(urls.map(normalizePageUrl))];
}

export type SourceFlags = { gsc: boolean; ga4: boolean };

export type GroupData = {
  series: DayNumbers[];
  // Pages that have any stored row in the range, per source.
  gscPages: Set<string>;
  ga4Pages: Set<string>;
};

const blank = (day: string): DayNumbers => ({
  day,
  clicks: 0,
  impressions: 0,
  positionWeight: 0,
  sessions: 0,
  engaged: 0,
  keyEvents: 0,
  seconds: 0,
});

export async function loadGroup(
  projectId: string,
  keys: string[],
  range: DayRange,
  sources: SourceFlags,
): Promise<GroupData> {
  const byDay = new Map<string, DayNumbers>();
  const at = (day: string) => {
    const found = byDay.get(day) ?? blank(day);
    byDay.set(day, found);
    return found;
  };
  const gscPages = new Set<string>();
  const ga4Pages = new Set<string>();
  if (keys.length > 0 && sources.gsc) {
    for (const row of await HistoryRepository.gscPageDays(
      projectId,
      keys,
      range.start,
      range.end,
    )) {
      const d = at(row.day);
      d.clicks += row.clicks;
      d.impressions += row.impressions;
      d.positionWeight += row.position * row.impressions;
      gscPages.add(row.page);
    }
  }
  if (keys.length > 0 && sources.ga4) {
    for (const row of await HistoryRepository.ga4PageDays(
      projectId,
      keys,
      range.start,
      range.end,
    )) {
      const d = at(row.day);
      d.sessions += row.sessions;
      d.engaged += row.engagedSessions;
      d.keyEvents += row.keyEvents;
      d.seconds += row.engagementSeconds;
      ga4Pages.add(row.page);
    }
  }
  return {
    series: [...byDay.values()],
    gscPages,
    ga4Pages,
  };
}

/** Fill any gaps in the stored history for one source. false when the source
 *  is not connected or Google refused. */
export async function ensureSource(
  projectId: string,
  source: "gsc" | "ga4",
  range: DayRange,
  maxStretches = 3,
): Promise<{ covered: boolean; error: string | null }> {
  try {
    const covered = await HistoryService.ensureRange(
      projectId,
      source,
      range,
      maxStretches,
    );
    return { covered, error: null };
  } catch (error) {
    return {
      covered: false,
      error: error instanceof Error ? error.message : "Could not read it.",
    };
  }
}

export type Baseline = {
  capturedAt: string;
  before: DayRange;
  windowDays: number;
  covered: SourceFlags;
  test: Totals;
  control: Totals | null;
  pages: Array<{
    url: string;
    role: "test" | "control";
    clicks: number;
    impressions: number;
    sessions: number;
    keyEvents: number;
  }>;
  // What the test pages looked like the day the clock started.
  pageState: Array<{
    url: string;
    title: string;
    metaTitle: string | null;
    metaDescription: string | null;
    wordCount: number;
  }>;
};

export function parseBaseline(json: string | null): Baseline | null {
  if (!json) return null;
  try {
    const value: unknown = JSON.parse(json);
    return isBaseline(value) ? value : null;
  } catch {
    return null;
  }
}

function isBaseline(value: unknown): value is Baseline {
  return (
    typeof value === "object" &&
    value !== null &&
    "before" in value &&
    "test" in value &&
    "covered" in value
  );
}

/** Capture the numbers and page state the experiment starts from. */
export async function freezeBaseline(input: {
  projectId: string;
  before: DayRange;
  windowDays: number;
  testUrls: string[];
  controlUrls: string[];
}): Promise<Baseline> {
  const { projectId, before } = input;
  const [gsc, ga4] = await Promise.all([
    ensureSource(projectId, "gsc", before),
    ensureSource(projectId, "ga4", before),
  ]);
  const covered = { gsc: gsc.covered, ga4: ga4.covered };
  const testKeys = toKeys(input.testUrls);
  const controlKeys = toKeys(input.controlUrls);
  const [test, control] = await Promise.all([
    loadGroup(projectId, testKeys, before, covered),
    controlKeys.length > 0
      ? loadGroup(projectId, controlKeys, before, covered)
      : Promise.resolve(null),
  ]);
  const perPage = async (urls: string[], role: "test" | "control") => {
    const out: Baseline["pages"] = [];
    for (const url of urls) {
      const group = await loadGroup(projectId, toKeys([url]), before, covered);
      const t = totalsIn(group.series, before);
      out.push({
        url,
        role,
        clicks: t.clicks,
        impressions: t.impressions,
        sessions: t.sessions,
        keyEvents: t.keyEvents,
      });
    }
    return out;
  };
  const wanted = new Set(testKeys);
  const wp = (await WordpressRepository.listAllPages(projectId)).filter((p) =>
    wanted.has(normalizePageUrl(p.url)),
  );
  return {
    capturedAt: new Date().toISOString(),
    before,
    windowDays: input.windowDays,
    covered,
    test: totalsIn(test.series, before),
    control: control ? totalsIn(control.series, before) : null,
    pages: [
      ...(await perPage(input.testUrls, "test")),
      ...(await perPage(input.controlUrls, "control")),
    ],
    pageState: wp.map((p) => ({
      url: p.url,
      title: p.title,
      metaTitle: p.metaTitle,
      metaDescription: p.metaDescription,
      wordCount: p.wordCount,
    })),
  };
}
