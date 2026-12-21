import { sort } from "remeda";
import { z } from "zod";
import { PageSpeedRepository } from "@/server/features/pagespeed/repositories/PageSpeedRepository";
import { PageSpeedService } from "@/server/features/pagespeed/services/PageSpeedService";
import { normalizePageUrl } from "@/server/features/seo-lab/services/experimentReadout";
import { PageScoreRepository } from "@/server/features/page-score/repositories/PageScoreRepository";
import { loadPageInputs } from "@/server/features/page-score/services/PageScoreInputs";
import { addDays } from "@/shared/experiments/windows";
import { averageChange, summarizeScores } from "@/shared/gbp/scoreSummary";
import { scoreTrend } from "@/shared/gbp/scoreTrend";
import { weakestCheck } from "@/shared/page-score/meta";
import { buildPageScorecard } from "@/shared/page-score/scorecard";
import type { PageCheckId } from "@/shared/page-score/types";

// Scores every page from what OpenSEO already stores, so it makes no outside
// calls and costs no credits. Each round keeps one score per page per day,
// which is what the month-on-month view reads.

const HISTORY_DAYS = 400;
const checksSchema = z.record(z.string(), z.number().nullable());

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Scores every page of the project and saves today's snapshot. */
async function scoreProject(projectId: string): Promise<{ scored: number }> {
  const now = new Date();
  const pages = await loadPageInputs(projectId, now);
  const day = today();
  const rows = pages.flatMap(({ key, input }) => {
    const card = buildPageScorecard(input);
    if (card.score === null) return [];
    return [
      {
        projectId,
        day,
        page: key,
        url: input.url,
        title: input.title?.trim() || input.url,
        score: card.score,
        checks: JSON.stringify(
          Object.fromEntries(
            card.checks.map((c) => [
              c.id,
              c.points === null ? null : Math.round(c.points * 100),
            ]),
          ),
        ),
      },
    ];
  });
  await PageScoreRepository.saveMany(rows);
  await PageScoreRepository.deleteBefore(
    projectId,
    addDays(day, -HISTORY_DAYS),
  );
  return { scored: rows.length };
}

function parseChecks(raw: string): Partial<Record<PageCheckId, number | null>> {
  try {
    const parsed = checksSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : {};
  } catch {
    return {};
  }
}

/** Every scored page with its latest score, change on a month ago, and the
 *  check that costs it the most. */
async function list(projectId: string) {
  const rows = await PageScoreRepository.listSince(
    projectId,
    addDays(today(), -HISTORY_DAYS),
  );
  const byPage = new Map<string, typeof rows>();
  for (const row of rows) {
    const group = byPage.get(row.page) ?? [];
    group.push(row);
    byPage.set(row.page, group);
  }
  const pages = [...byPage.entries()].map(([page, group]) => {
    const ordered = sort(group, (a, b) => a.day.localeCompare(b.day));
    const history = ordered.map((r) => ({ day: r.day, score: r.score }));
    const trend = scoreTrend(history);
    const newest = ordered[ordered.length - 1];
    return {
      page,
      url: newest.url,
      title: newest.title,
      score: newest.score,
      day: newest.day,
      change: trend.change,
      weakest: weakestCheck(parseChecks(newest.checks)),
      history,
    };
  });
  const summary = summarizeScores(pages);
  return {
    pages: sort(
      pages.map(({ history: _history, ...rest }) => rest),
      (a, b) => a.score - b.score,
    ),
    summary: { ...summary, change: averageChange(pages) },
    // Average by day, for the trend chart and the dashboard.
    trend: averageByDay(pages),
  };
}

function averageByDay(
  pages: Array<{ history: Array<{ day: string; score: number }> }>,
) {
  const totals = new Map<string, { sum: number; count: number }>();
  for (const page of pages) {
    for (const point of page.history) {
      const entry = totals.get(point.day) ?? { sum: 0, count: 0 };
      entry.sum += point.score;
      entry.count += 1;
      totals.set(point.day, entry);
    }
  }
  return sort([...totals.entries()], ([a], [b]) => a.localeCompare(b)).map(
    ([day, { sum, count }]) => ({
      day,
      average: Math.round(sum / count),
      pages: count,
    }),
  );
}

/** The full scorecard for one page, built live from today's stored numbers. */
async function detail(projectId: string, url: string) {
  const page = normalizePageUrl(url);
  const pages = await loadPageInputs(projectId, new Date());
  const match = pages.find((p) => p.key === page);
  if (!match) return null;
  const saved = await PageScoreRepository.listSince(
    projectId,
    addDays(today(), -HISTORY_DAYS),
  );
  const history = sort(
    saved.filter((r) => r.page === page),
    (a, b) => a.day.localeCompare(b.day),
  ).map((r) => ({ day: r.day, score: r.score }));
  return {
    page,
    url: match.input.url,
    title: match.input.title?.trim() || match.input.url,
    card: buildPageScorecard(match.input),
    history,
    speed: await speedFor(projectId, page),
  };
}

const opportunitiesSchema = z.array(
  z.object({ title: z.string(), savingsMs: z.number() }),
);

function parseOpportunities(raw: string) {
  try {
    const parsed = opportunitiesSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

const SPEED_RUNS_READ = 600;
const SPEED_HISTORY = 12;

/** The page's PageSpeed Insights readings: the newest in full and the scores
 *  of earlier runs, oldest first. null when it has never been checked. */
async function speedFor(projectId: string, page: string) {
  const runs = await PageSpeedRepository.listRuns(projectId, SPEED_RUNS_READ);
  const mine = runs.filter(
    (r) =>
      r.strategy === "mobile" &&
      r.score !== null &&
      normalizePageUrl(r.url) === page,
  );
  const latest = mine[0];
  if (!latest) return null;
  return {
    checkedAt: latest.checkedAt,
    score: latest.score,
    lcpMs: latest.lcpMs,
    fcpMs: latest.fcpMs,
    tbtMs: latest.tbtMs,
    clsMilli: latest.clsMilli,
    fieldLcpMs: latest.fieldLcpMs,
    fieldInpMs: latest.fieldInpMs,
    fieldClsMilli: latest.fieldClsMilli,
    opportunities: parseOpportunities(latest.opportunities),
    history: sort(mine.slice(0, SPEED_HISTORY), (a, b) =>
      a.checkedAt.localeCompare(b.checkedAt),
    ).map((r) => ({ day: r.checkedAt.slice(0, 10), score: r.score })),
  };
}

/** Runs PageSpeed Insights on one page now. Free, but a slow outbound call. */
async function checkSpeed(projectId: string, url: string) {
  const page = normalizePageUrl(url);
  const pages = await loadPageInputs(projectId, new Date());
  const match = pages.find((p) => p.key === page);
  if (!match) return { checked: false };
  await PageSpeedService.checkUrl(projectId, match.input.url);
  return { checked: true };
}

export const PageScoreService = { scoreProject, list, detail, checkSpeed };
