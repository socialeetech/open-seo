import { totalsByQuery, type QueryTotals } from "./aggregate";
import {
  clamp,
  expectedCtr,
  hasAnyTerm,
  logScale,
  pathOf,
  wordsOf,
} from "./ctr";
import type {
  Demand,
  Opportunity,
  OpportunityKind,
  PlanSettings,
  Row,
  ScoreParts,
} from "./types";

// Weights follow the plan the team agreed: fit with the business counts most,
// then how much room there is, then how much traffic is at stake.
const WEIGHTS = {
  fit: 0.3,
  room: 0.25,
  traffic: 0.2,
  feasibility: 0.15,
  trend: 0.1,
};
const MIN_IMPRESSIONS = 10;
const MIN_CTR_IMPRESSIONS = 30;
const MIN_VOLUME = 30;
const MAX_ROWS = 300;

const INTENT_FIT: Record<string, number> = {
  transactional: 90,
  commercial: 75,
  informational: 45,
  navigational: 30,
};

export function priorityOf(parts: ScoreParts): number {
  return Math.round(
    parts.fit * WEIGHTS.fit +
      parts.room * WEIGHTS.room +
      parts.traffic * WEIGHTS.traffic +
      parts.feasibility * WEIGHTS.feasibility +
      parts.trend * WEIGHTS.trend,
  );
}

function fitOf(
  query: string,
  intent: string | null,
  settings: PlanSettings,
): number {
  const base = INTENT_FIT[intent?.toLowerCase() ?? ""] ?? 50;
  return hasAnyTerm(query, settings.priorityTerms)
    ? clamp(base + 35, 0, 100)
    : base;
}

function trendOf(now: number, before: number | undefined): number {
  if (before === undefined) return 50;
  const change = (now - before) / Math.max(before, 10);
  return Math.round(50 + 50 * clamp(change, -1, 1));
}

function roomOf(kind: OpportunityKind, position: number, ctrRatio: number) {
  if (kind === "create") return 60;
  if (kind === "ctr") return Math.round(clamp((1 - ctrRatio) * 100, 0, 100));
  if (position <= 10) return 75;
  if (position <= 20) return 100;
  return 70;
}

function feasibilityOf(
  kind: OpportunityKind,
  position: number,
  difficulty: number | null,
): number {
  if (difficulty !== null) return clamp(100 - difficulty, 0, 100);
  if (kind === "ctr") return 90;
  if (kind === "create") return 50;
  if (position <= 10) return 85;
  return position <= 20 ? 80 : 55;
}

type Draft = Omit<Opportunity, "priority" | "parts" | "id"> & {
  intent: string | null;
  trendBase: number | undefined;
  trafficBase: number;
  ctrRatio: number;
};

function describe(draft: Draft): { why: string; action: string } {
  const spot = draft.position === null ? "" : `#${Math.round(draft.position)}`;
  const where = draft.page ? pathOf(draft.page) : "";
  if (draft.kind === "create") {
    return {
      why: `About ${draft.volume?.toLocaleString() ?? "some"} searches a month, and this site doesn't show up for it in Search Console.`,
      action: `Add a page or a clearly headed section that answers "${draft.query}", then link to it from the closest existing page.`,
    };
  }
  if (draft.kind === "ctr") {
    return {
      why: `Ranks ${spot} but only ${((draft.ctr ?? 0) * 100).toFixed(1)}% click, against about ${(expectedCtr(draft.position ?? 1) * 100).toFixed(0)}% typical for that spot.`,
      action: `Rewrite the title and meta description of ${where} so they promise exactly what "${draft.query}" searchers want. Put the words they used near the start.`,
    };
  }
  return {
    why: `Sits at ${spot} with ${draft.impressions.toLocaleString()} views in 28 days. Close enough to move up.`,
    action: `Strengthen ${where}: match the title and main heading to "${draft.query}", add a section that answers it directly, and link to it from two related pages.`,
  };
}

function fromQuery(t: QueryTotals, demand: Map<string, Demand>): Draft | null {
  const d = demand.get(t.query);
  const base = {
    query: t.query,
    page: t.topPage,
    position: t.position,
    impressions: t.impressions,
    clicks: t.clicks,
    ctr: t.impressions > 0 ? t.clicks / t.impressions : 0,
    volume: d?.volume ?? null,
    difficulty: d?.difficulty ?? null,
    intent: d?.intent ?? null,
    trendBase: undefined,
    trafficBase: t.impressions,
    why: "",
    action: "",
  };
  const typical = expectedCtr(t.position);
  if (t.position <= 5 && t.impressions >= MIN_CTR_IMPRESSIONS) {
    const ratio = base.ctr / typical;
    if (ratio >= 0.6) return null;
    const gain = t.impressions * (typical * 0.8 - base.ctr);
    return {
      ...base,
      kind: "ctr",
      ctrRatio: ratio,
      estClicks: Math.max(0, Math.round(gain)),
    };
  }
  if (t.position > 5 && t.position <= 30 && t.impressions >= MIN_IMPRESSIONS) {
    const gain = t.impressions * (expectedCtr(5) - expectedCtr(t.position));
    return {
      ...base,
      kind: "push",
      ctrRatio: 1,
      estClicks: Math.max(0, Math.round(gain)),
    };
  }
  return null;
}

function seenInSearch(
  keyword: string,
  seen: Set<string>,
  words: Set<string>[],
) {
  if (seen.has(keyword)) return true;
  const stems = wordsOf(keyword);
  if (stems.length === 0) return true;
  return words.some((w) => stems.every((s) => w.has(s)));
}

export function findOpportunities(input: {
  current: Row[];
  previous: Row[];
  demand: Demand[];
  settings: PlanSettings;
}): Opportunity[] {
  const { settings } = input;
  const now = totalsByQuery(input.current);
  const before = totalsByQuery(input.previous);
  const demand = new Map(input.demand.map((d) => [d.keyword.toLowerCase(), d]));
  const drafts: Draft[] = [];

  for (const t of now.values()) {
    if (hasAnyTerm(t.query, settings.ignoreTerms)) continue;
    const draft = fromQuery(t, demand);
    if (draft) {
      draft.trendBase = before.get(t.query)?.impressions;
      drafts.push(draft);
    }
  }

  const seen = new Set(now.keys());
  const wordSets = [...now.keys()].map((q) => new Set(wordsOf(q)));
  const hasHistory = now.size > 0;
  for (const d of input.demand) {
    const keyword = d.keyword.toLowerCase();
    if (d.volume < MIN_VOLUME || hasAnyTerm(keyword, settings.ignoreTerms))
      continue;
    // Without Search Console data every keyword would look unseen.
    if (!hasHistory || seenInSearch(keyword, seen, wordSets)) continue;
    drafts.push({
      kind: "create",
      query: d.keyword,
      page: null,
      position: null,
      impressions: 0,
      clicks: 0,
      ctr: null,
      volume: d.volume,
      difficulty: d.difficulty,
      intent: d.intent,
      trendBase: undefined,
      trafficBase: d.volume,
      ctrRatio: 1,
      estClicks: Math.round(d.volume * expectedCtr(8)),
      why: "",
      action: "",
    });
  }

  const ceiling = Math.max(1, ...drafts.map((d) => d.trafficBase));
  const scored = drafts.map((draft, index): Opportunity => {
    const parts: ScoreParts = {
      fit: fitOf(draft.query, draft.intent, settings),
      room: roomOf(draft.kind, draft.position ?? 99, draft.ctrRatio),
      traffic: Math.round(logScale(draft.trafficBase, ceiling)),
      feasibility: feasibilityOf(
        draft.kind,
        draft.position ?? 99,
        draft.difficulty,
      ),
      trend: trendOf(draft.impressions, draft.trendBase),
    };
    const words = describe(draft);
    return {
      id: `${draft.kind}:${index}:${draft.query}`,
      kind: draft.kind,
      query: draft.query,
      page: draft.page,
      position: draft.position,
      impressions: draft.impressions,
      clicks: draft.clicks,
      ctr: draft.ctr,
      volume: draft.volume,
      difficulty: draft.difficulty,
      priority: priorityOf(parts),
      parts,
      estClicks: draft.estClicks,
      why: words.why,
      action: words.action,
    };
  });
  const ranked = [...scored];
  ranked.sort((a, b) => b.priority - a.priority || b.estClicks - a.estClicks);
  return ranked.slice(0, MAX_ROWS);
}
