import { sort } from "remeda";

// Turns the numbers we already hold (Search Console, Bing, feeds, page scores)
// into one ranked list of "do this now" actions. No credits are spent: every
// input is data the project has already read.

export type BriefSource = "google" | "bing" | "ecommerce" | "pages";

export type BriefAction = {
  key: string;
  source: BriefSource;
  kind: string;
  title: string;
  why: string;
  evidence: string;
  /** Extra clicks a month if it works, or null when it can't be sized. */
  estClicks: number | null;
  /** 0 to 100, higher first. */
  priority: number;
  /** The tool or page to open to do the work. */
  next: string;
};

export type SearchRow = {
  query: string;
  page: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
};

export type DemandRow = {
  label: string;
  clicks: number;
  impressions: number;
  position: number | null;
};

// What a page at this spot normally earns, so a result well below it has a
// weak title or description rather than a ranking problem.
const NORMAL_CTR = [
  0.28, 0.15, 0.1, 0.07, 0.05, 0.04, 0.03, 0.025, 0.02, 0.018,
];

export function normalCtr(position: number): number {
  if (position <= 1) return NORMAL_CTR[0];
  if (position <= 10) return NORMAL_CTR[Math.round(position) - 1];
  return position <= 20 ? 0.01 : 0.004;
}

const MIN_IMPRESSIONS = 100;
const BING_MIN_IMPRESSIONS = 20;

function priorityFor(estClicks: number, base: number): number {
  return Math.min(95, base + Math.round(Math.sqrt(estClicks) * 3));
}

function path(url: string): string {
  try {
    return new URL(url).pathname || "/";
  } catch {
    return url;
  }
}

/** Ranking on page one but clicked far less than that spot usually earns. */
export function lowCtrActions(rows: SearchRow[]): BriefAction[] {
  const out: BriefAction[] = [];
  for (const row of rows) {
    if (row.position > 10 || row.impressions < MIN_IMPRESSIONS) continue;
    const gap = normalCtr(row.position) - row.ctr;
    if (row.ctr >= normalCtr(row.position) * 0.6) continue;
    const estClicks = Math.round(row.impressions * gap);
    if (estClicks < 3) continue;
    out.push({
      key: `google:ctr:${row.query}:${row.page}`,
      source: "google",
      kind: "low-ctr",
      title: `Rewrite the title and description for "${row.query}"`,
      why: "It already ranks on page one but few people click. A clearer title and description is the cheapest fix.",
      evidence: `${row.impressions} impressions, ${(row.ctr * 100).toFixed(1)}% clicked at position ${row.position.toFixed(1)} (about ${(normalCtr(row.position) * 100).toFixed(0)}% is normal). Page ${path(row.page)}.`,
      estClicks,
      priority: priorityFor(estClicks, 55),
      next: "get_search_console_performance, then edit the page's title and meta description",
    });
  }
  return out;
}

/** Just off page one: a small push moves these onto it. */
export function strikingActions(rows: SearchRow[]): BriefAction[] {
  const out: BriefAction[] = [];
  for (const row of rows) {
    if (row.position <= 10 || row.position > 20) continue;
    if (row.impressions < MIN_IMPRESSIONS) continue;
    const estClicks = Math.round(row.impressions * (normalCtr(8) - row.ctr));
    if (estClicks < 3) continue;
    out.push({
      key: `google:push:${row.query}:${row.page}`,
      source: "google",
      kind: "page-two",
      title: `Push "${row.query}" onto page one`,
      why: "It sits at the top of page two. More depth on the page and a few internal links usually move it.",
      evidence: `${row.impressions} impressions at position ${row.position.toFixed(1)}. Page ${path(row.page)}.`,
      estClicks,
      priority: priorityFor(estClicks, 45),
      next: "get_search_opportunities, then add the missing sections and internal links",
    });
  }
  return out;
}

/** What people search for on Bing that the site does not win. When Google's
 *  queries are known, a query Google never showed is a true content gap. */
export function bingActions(
  rows: DemandRow[],
  googleQueries: Set<string> | null,
): BriefAction[] {
  const out: BriefAction[] = [];
  for (const row of rows) {
    if (row.impressions < BING_MIN_IMPRESSIONS) continue;
    const position = row.position;
    const winning = position !== null && position <= 10 && row.clicks > 0;
    if (winning) continue;
    const onlyOnBing =
      googleQueries !== null && !googleQueries.has(row.label.toLowerCase());
    const estClicks = Math.round(row.impressions * 0.03);
    out.push({
      key: `bing:${row.label}`,
      source: "bing",
      kind: onlyOnBing ? "content-gap" : "bing-weak",
      title: onlyOnBing
        ? `Cover "${row.label}": people find you on Bing but Google never shows you`
        : `Improve the page Bing shows for "${row.label}"`,
      why: onlyOnBing
        ? "There is demand and a page Bing already tries, but no Google visibility. A page that answers it directly can win on both."
        : "Bing shows the site for this search and gets few clicks.",
      evidence: `${row.impressions} Bing impressions, ${row.clicks} clicks, position ${position === null ? "unknown" : position.toFixed(1)}.`,
      estClicks,
      priority: priorityFor(estClicks, onlyOnBing ? 50 : 35),
      next: "get_bing_webmaster_performance, then write or improve the page",
    });
  }
  return out;
}

export type PageRow = {
  page: string;
  score: number;
  weakest: { label: string } | null;
};

/** Pages whose own checks say they are held back. */
export function pageActions(pages: PageRow[]): BriefAction[] {
  return pages
    .filter((p) => p.score < 60 && p.weakest)
    .map((p) => ({
      key: `pages:${p.page}`,
      source: "pages" as const,
      kind: "weak-page",
      title: `Fix "${p.weakest?.label ?? "the weakest check"}" on ${p.page}`,
      why: "This page scores low, and this is the single check costing it the most.",
      evidence: `Page score ${p.score} out of 100.`,
      estClicks: null,
      priority: 30 + Math.round((60 - p.score) / 2),
      next: "get_page_scores for the full scorecard",
    }));
}

export function rankActions(
  actions: BriefAction[],
  limit: number,
): BriefAction[] {
  return sort(
    actions,
    (a, b) =>
      b.priority - a.priority || (b.estClicks ?? 0) - (a.estClicks ?? 0),
  ).slice(0, limit);
}
