import { GscService } from "@/server/features/gsc/services/GscService";
import { HistoryRepository } from "@/server/features/seo-lab/repositories/HistoryRepository";
import { DropWatchRepository } from "@/server/features/seo-lab/repositories/DropWatchRepository";
import { SeoLabRepository } from "@/server/features/seo-lab/repositories/SeoLabRepository";
import { SeoTaskRepository } from "@/server/features/seo-lab/repositories/SeoTaskRepository";
import { normalizePageUrl } from "@/server/features/seo-lab/services/experimentReadout";
import {
  busiest,
  queryLosses,
  readDays,
  readSearchConsole,
} from "@/server/features/seo-lab/services/dropSearchConsole";
import { lastSettledDay } from "@/server/features/seo-lab/services/HistoryService";
import { readLivePage } from "@/server/features/seo-lab/services/livePage";
import { runApprovedLooks } from "@/server/features/seo-lab/services/paidLook";
import { findSpam } from "@/server/features/seo-lab/services/spamWatch";
import { describeError } from "@/server/lib/errors";
import {
  BASELINE_DAYS,
  detectDrop,
  DROP_DAYS,
  hasRecovered,
  type Drop,
  type SearchDay,
} from "@/shared/drop-watch/detect";
import {
  dropTask,
  type DropEvidence,
  type DropSubject,
} from "@/shared/drop-watch/diagnose";
import { losers, lostPages, type LostPage } from "@/shared/drop-watch/losers";
import { addDays } from "@/shared/experiments/windows";
import { mergeGsc } from "@/shared/experiments/historyPlan";
import type { TaskDraft } from "@/shared/seo-tasks/types";

// Watches the stored daily Search Console numbers for searches and pages that
// fall three days running, checks the page for a cause, and files a task.
// Google's free APIs and the site itself only. Anything that costs money is
// written into the task as a request for a person to approve.

/**
 * The most falls confirmed with Google per project and day. Each takes up to a
 * dozen outside requests, and Workers Free allows 50 per run.
 */
const MAX_LOOKS = 3;
/** From here on, one page explains the whole site's fall. */
const MOSTLY_SHARE = 0.5;
/** One drop is one task, even while it keeps falling. */
const SAME_DROP_DAYS = 28;
const CHANGES_LOOKBACK_DAYS = 14;
const MAX_CHANGES = 5;

type Kind = DropSubject["kind"];
const keyOf = (kind: Kind, firstDay: string, name: string) =>
  `drop:${kind}:${firstDay}:${name}`;

const KINDS: Kind[] = ["query", "page", "site"];

function parseKey(key: string) {
  const match = /^drop:(\w+):(\d{4}-\d{2}-\d{2}):(.*)$/s.exec(key);
  const kind = KINDS.find((k) => k === match?.[1]);
  return match && kind
    ? { kind, firstDay: match[2] ?? "", name: match[3] ?? "" }
    : null;
}

async function indexVerdict(projectId: string, url: string) {
  const { results } = await GscService.inspectUrls({ projectId, urls: [url] });
  const status = results[0]?.result?.indexStatusResult;
  return status?.verdict
    ? {
        // NEUTRAL means Google left the page out on purpose.
        indexed: status.verdict === "PASS" || status.verdict === "PARTIAL",
        state: status.coverageState ?? status.verdict,
      }
    : null;
}

type ChangeRow = Awaited<
  ReturnType<typeof SeoLabRepository.listChanges>
>[number];

async function investigate(input: {
  projectId: string;
  subject: DropSubject;
  drop: Drop;
  changes: ChangeRow[];
  known?: Partial<DropEvidence>;
}) {
  const { projectId, subject, drop } = input;
  const page = normalizePageUrl(subject.url);
  const [live, index] = await Promise.all([
    readLivePage(subject.url),
    indexVerdict(projectId, subject.url).catch(() => null),
  ]);
  return dropTask(
    keyOf(subject.kind, drop.firstDay, subject.name),
    subject,
    drop,
    {
      page: live,
      index,
      otherPage: null,
      lostQueries: [],
      stoppedQueries: [],
      lostPages: [],
      mostlyOnePage: false,
      ...input.known,
      changes: input.changes
        .filter(
          (c) =>
            c.changeDate >= addDays(drop.firstDay, -CHANGES_LOOKBACK_DAYS) &&
            c.changeDate <= drop.lastDay &&
            (c.url === null ||
              (subject.kind === "site" && !input.known?.mostlyOnePage) ||
              normalizePageUrl(c.url) === page),
        )
        .slice(0, MAX_CHANGES)
        .map((c) => ({ day: c.changeDate, summary: c.summary })),
    },
  );
}

async function subjectDays(
  projectId: string,
  kind: Kind,
  name: string,
  from: string,
  to: string,
): Promise<SearchDay[]> {
  if (kind === "site") return DropWatchRepository.siteDays(projectId, from, to);
  return kind === "page"
    ? HistoryRepository.gscPageDays(projectId, [name], from, to)
    : DropWatchRepository.queryDays(projectId, name, from, to);
}

/** One search or page: its task when it fell, or null when it's fine. */
async function checkSubject(input: {
  projectId: string;
  kind: "query" | "page";
  name: string;
  firstDay: string;
  range: { start: string; end: string };
  changes: ChangeRow[];
  /** Pages known to be down. A search that fell with its page is part of that. */
  downPages: Set<string>;
  budget: { looks: number };
}) {
  const { projectId, kind, name, firstDay, range, changes, downPages } = input;
  const { budget } = input;
  const stored = await subjectDays(
    projectId,
    kind,
    name,
    range.start,
    range.end,
  );
  if (!detectDrop(stored, firstDay)) return null;
  budget.looks--;
  // Only the busiest rows of a day are stored, so a missing day may just be a
  // trimmed one. Google's own answer decides.
  const rows = await readDays(projectId, kind, name, range);
  const drop = detectDrop(
    mergeGsc(rows.map((r) => ({ ...r, key: name }))),
    firstDay,
  );
  const url = busiest(rows.filter((r) => r.day < firstDay));
  if (!drop || !url) return null;
  if (kind === "query") {
    if (downPages.has(normalizePageUrl(url))) return null;
    const now = busiest(rows.filter((r) => r.day >= firstDay));
    const moved = now && normalizePageUrl(now) !== normalizePageUrl(url);
    return investigate({
      projectId,
      subject: { kind, name, url, query: name },
      drop,
      changes,
      known: { otherPage: moved ? now : null },
    });
  }
  const byQuery = await readSearchConsole(
    projectId,
    "query",
    { dimension: "page", operator: "equals", expression: url },
    range,
  );
  downPages.add(name);
  return investigate({
    projectId,
    subject: {
      kind,
      name,
      url,
      query: busiest(byQuery.filter((r) => r.day < firstDay)),
    },
    drop,
    changes,
    known: queryLosses(byQuery, firstDay),
  });
}

/** The whole site: one job, about the page that lost the most of it. */
async function checkSite(input: {
  projectId: string;
  drop: Drop;
  range: { start: string; end: string };
  changes: ChangeRow[];
  pages: LostPage[];
}) {
  const { projectId, drop, range, changes, pages } = input;
  const [worst] = pages;
  // Google's own address for it: the project's domain may lack the "www" the
  // site answers on.
  const worstUrl = worst
    ? busiest(await readDays(projectId, "page", worst.page, range))
    : null;
  const mostlyOnePage =
    worst !== undefined &&
    worstUrl !== null &&
    drop.kind === "clicks" &&
    worst.expected - worst.clicks >=
      (drop.expectedClicks - drop.clicks) * MOSTLY_SHARE;
  const domain = await DropWatchRepository.projectDomain(projectId);
  const home = worstUrl
    ? new URL("/", worstUrl).href
    : domain && `https://${domain}/`;
  const url = mostlyOnePage ? worstUrl : home;
  if (!url) return null;
  const byQuery = mostlyOnePage
    ? await readSearchConsole(
        projectId,
        "query",
        { dimension: "page", operator: "equals", expression: url },
        range,
      )
    : [];
  const losses = queryLosses(byQuery, drop.firstDay);
  return investigate({
    projectId,
    subject: {
      kind: "site",
      name: "",
      url,
      query:
        losses.stoppedQueries[0] ??
        busiest(byQuery.filter((r) => r.day < drop.firstDay)),
    },
    drop,
    changes,
    known: { ...losses, lostPages: pages, mostlyOnePage },
  });
}

type Found = { draft: TaskDraft; paidCheck: string | null };

async function findDrops(input: {
  projectId: string;
  firstDay: string;
  range: { start: string; end: string };
  changes: ChangeRow[];
  alreadyFiled: (kind: Kind, name: string) => boolean;
  /** Pages with an open job. Grows as more are found. */
  downPages: Set<string>;
}): Promise<Found[]> {
  const { projectId, firstDay, range, changes, alreadyFiled, downPages } =
    input;
  const usualEnd = addDays(firstDay, -1);
  const siteDays = await subjectDays(
    projectId,
    "site",
    "",
    range.start,
    range.end,
  );
  // Some of the three days missing altogether is Google running late, not a
  // fall. All three missing is a site that has gone.
  const reported = siteDays.filter((d) => d.day >= firstDay).length;
  if (reported > 0 && reported < DROP_DAYS) return [];
  const site = detectDrop(siteDays, firstDay);
  // One cause behind everything: a list of single pages would bury it.
  if (site && alreadyFiled("site", "")) return [];

  const [pagesNow, pagesUsual] = await Promise.all([
    pageTotals(projectId, firstDay, range.end),
    pageTotals(projectId, range.start, usualEnd),
  ]);
  if (site) {
    const task = await checkSite({
      projectId,
      drop: site,
      range,
      changes,
      pages: lostPages(pagesNow, pagesUsual),
    });
    return task ? [task] : [];
  }

  const [queriesNow, queriesUsual] = await Promise.all([
    DropWatchRepository.queryTotals(projectId, firstDay, range.end),
    DropWatchRepository.queryTotals(projectId, range.start, usualEnd),
  ]);
  // Pages come first, so a search that fell with its page isn't a second job.
  const candidates = [
    ...losers(pagesNow, pagesUsual).map((name) => ({
      kind: "page" as const,
      name,
    })),
    ...losers(
      queriesNow.map((r) => ({ ...r, name: r.query })),
      queriesUsual.map((r) => ({ ...r, name: r.query })),
    ).map((name) => ({ kind: "query" as const, name })),
  ];
  const found: Found[] = [];
  const budget = { looks: MAX_LOOKS };
  for (const { kind, name } of candidates) {
    if (budget.looks <= 0) break;
    if (alreadyFiled(kind, name)) continue;
    try {
      const task = await checkSubject({
        projectId,
        kind,
        name,
        firstDay,
        range,
        changes,
        downPages,
        budget,
      });
      if (task) found.push(task);
    } catch (error) {
      console.error("[drop-watch] check failed:", projectId, error);
    }
  }
  return found;
}

const pageTotals = async (projectId: string, from: string, to: string) =>
  (await HistoryRepository.gscPageTotals(projectId, from, to)).map((r) => ({
    ...r,
    name: r.page,
  }));

/** One check failing must not cost what the others found. */
function failed<T>(check: string, error: unknown, fallback: T): T {
  console.error(`[drop-watch] ${check} check failed:`, describeError(error));
  return fallback;
}

async function checkProject(projectId: string, lastDay: string) {
  const firstDay = addDays(lastDay, 1 - DROP_DAYS);
  const range = { start: addDays(firstDay, -BASELINE_DAYS), end: lastDay };
  const [tasks, changes] = await Promise.all([
    SeoTaskRepository.listExisting(projectId),
    SeoLabRepository.listChanges(projectId),
  ]);
  const known = tasks.flatMap((task) => {
    const parsed = parseKey(task.key);
    return parsed ? [{ ...task, ...parsed }] : [];
  });

  const resolve: string[] = [];
  for (const task of known) {
    if (task.status !== "open" && task.status !== "doing") continue;
    const days = await subjectDays(
      projectId,
      task.kind,
      task.name,
      addDays(task.firstDay, -BASELINE_DAYS),
      lastDay,
    );
    if (hasRecovered(days, task.firstDay, lastDay)) resolve.push(task.id);
  }

  const alreadyFiled = (kind: Kind, name: string) =>
    known.some(
      (t) =>
        t.kind === kind &&
        t.name === name &&
        (t.status === "open" ||
          t.status === "doing" ||
          // Closed because the numbers came back: a new fall is a new job.
          (!(t.status === "done" && t.autoResolved) &&
            t.firstDay >= addDays(firstDay, -SAME_DROP_DAYS))),
    );
  const found: Found[] = await findDrops({
    projectId,
    firstDay,
    range,
    changes,
    alreadyFiled,
    downPages: new Set(
      known
        .filter(
          (t) =>
            t.kind === "page" && (t.status === "open" || t.status === "doing"),
        )
        .map((t) => t.name),
    ),
  }).catch((error) => failed<Found[]>("drops", error, []));
  const spam = await findSpam(projectId, lastDay, tasks).catch((error) =>
    failed("spam", error, null),
  );
  if (spam) found.push({ draft: spam, paidCheck: null });

  await SeoTaskRepository.applyPlan(
    projectId,
    { insert: found.map((f) => f.draft), refresh: [], resolve, withdraw: [] },
    new Date().toISOString(),
  );
  await askForPaidChecks(projectId, found);
  return { found: found.length, recovered: resolve.length };
}

async function askForPaidChecks(projectId: string, found: Found[]) {
  const asks = found.filter((f) => f.paidCheck !== null);
  if (asks.length === 0) return;
  const saved = await SeoTaskRepository.listExisting(projectId);
  for (const { draft, paidCheck } of asks) {
    const task = saved.find((t) => t.key === draft.key);
    if (task)
      await SeoTaskRepository.updateDetails(
        projectId,
        task.id,
        { proposal: paidCheck, approval: "requested" },
        new Date().toISOString(),
      );
  }
}

/**
 * One project per tick: the next one with new settled days. The day is marked
 * first, so a project that fails waits for tomorrow instead of blocking the
 * others. Paid looks a person said yes to run here too.
 */
async function runDue() {
  await runApprovedLooks();
  const freshest = addDays(lastSettledDay(), -2);
  const waiting = await DropWatchRepository.listUnchecked();
  const next = waiting.find(
    (w) =>
      w.newestDay !== null &&
      w.oldestDay !== null &&
      // A history still catching up would report falls from weeks ago.
      w.newestDay >= freshest &&
      w.oldestDay <= addDays(w.newestDay, 1 - DROP_DAYS - BASELINE_DAYS),
  );
  if (!next?.newestDay) return;
  await DropWatchRepository.markChecked(next.projectId, next.newestDay);
  const result = await checkProject(next.projectId, next.newestDay);
  if (result.found > 0 || result.recovered > 0)
    console.log("[drop-watch] checked", next.projectId, result);
}

export const DropWatchService = { runDue };
