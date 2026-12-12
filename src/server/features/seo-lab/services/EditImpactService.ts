import { GSC_DATA_LAG_DAYS } from "@/server/features/gsc/searchAnalytics";
import { GscService } from "@/server/features/gsc/services/GscService";
import { SeoLabRepository } from "@/server/features/seo-lab/repositories/SeoLabRepository";
import { WordpressRepository } from "@/server/features/seo-lab/repositories/WordpressRepository";
import {
  IMPACT_WINDOW_DAYS,
  MIN_POST_DAYS,
  readEdit,
  untouchedUrls,
} from "@/server/features/seo-lab/services/editImpact";
import {
  normalizePageUrl,
  resolveWindows,
  shiftDay,
} from "@/server/features/seo-lab/services/experimentReadout";
import { settle } from "@/server/features/seo-lab/services/PageInsightsService";

// Every WordPress edit, read automatically: the page's Search Console numbers
// for the 14 days after the edit against the 14 before, next to pages nobody
// touched over the same days. Nothing to log or start by hand.

// Each distinct edit day costs two Search Console calls, and a Worker has a
// small budget of outside calls per request. Older edits are counted, not read.
const MAX_EDIT_DATES = 8;

type Edit = { url: string; editDate: string; summary: string };

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** The newest edit of each page, grouped by the day it went live. */
function latestEditsByDay(
  changes: Awaited<ReturnType<typeof SeoLabRepository.listChanges>>,
) {
  const latest = new Map<string, Edit>();
  // Newest first, so the first change seen for a page is its latest.
  for (const change of changes) {
    if (change.createdBy !== "wordpress" || change.url === null) continue;
    const key = normalizePageUrl(change.url);
    if (!latest.has(key)) {
      latest.set(key, {
        url: change.url,
        editDate: change.changeDate,
        summary: change.summary,
      });
    }
  }
  const byDay = new Map<string, Edit[]>();
  for (const edit of latest.values()) {
    byDay.set(edit.editDate, [...(byDay.get(edit.editDate) ?? []), edit]);
  }
  return byDay;
}

async function getEditImpact(projectId: string) {
  const [changes, pages] = await Promise.all([
    SeoLabRepository.listChanges(projectId),
    WordpressRepository.listAllPages(projectId),
  ]);
  const byDay = latestEditsByDay(changes);
  const days = [...byDay.keys()];
  const shown = days.slice(0, MAX_EDIT_DATES);
  const omitted = days
    .slice(MAX_EDIT_DATES)
    .reduce((sum, day) => sum + (byDay.get(day)?.length ?? 0), 0);
  const allUrls = pages.map((page) => page.url);
  const lastDataDay = shiftDay(today(), -GSC_DATA_LAG_DAYS);

  const read = await settle(() =>
    Promise.all(
      shown.map(async (day) => {
        const edits = byDay.get(day) ?? [];
        const windows = resolveWindows({
          startDate: day,
          windowDays: IMPACT_WINDOW_DAYS,
          lastDataDay,
        });
        if (!windows || windows.postDays < MIN_POST_DAYS) {
          return { waiting: edits, impacts: [] };
        }
        const [pre, post] = await Promise.all(
          [windows.pre, windows.post].map((range) =>
            GscService.getPerformance({
              projectId,
              dimensions: ["page"],
              startDate: range.startDate,
              endDate: range.endDate,
              rowLimit: 25_000,
              dataState: "final",
            }),
          ),
        );
        const controlUrls = untouchedUrls(allUrls, changes, {
          startDate: windows.pre.startDate,
          endDate: windows.post.endDate,
        });
        return {
          waiting: [],
          impacts: edits.map((edit) =>
            readEdit({
              edit,
              windows,
              preRows: pre.rows,
              postRows: post.rows,
              controlUrls,
              changes,
            }),
          ),
        };
      }),
    ),
  );

  return {
    source: read.status,
    windowDays: IMPACT_WINDOW_DAYS,
    minDays: MIN_POST_DAYS,
    impacts: (read.value ?? []).flatMap((day) => day.impacts),
    waiting: (read.value ?? []).flatMap((day) => day.waiting),
    omitted,
  };
}

export const EditImpactService = { getEditImpact };
