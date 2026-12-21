import { expectedCtr } from "../seo-plan/ctr";
import {
  clamp01,
  makeCheck,
  type PageScoreCheck,
  type PageScoreInput,
} from "./types";

// Checks that read how the page is doing: Search Console, PageSpeed and
// Analytics numbers we already store. Each one is left unread (null) when the
// source isn't connected or the page has too little traffic to judge.

const MIN_IMPRESSIONS = 100;
const MIN_SESSIONS = 30;

const noSearch = "Search Console history isn't stored for this site yet.";

export function seenInSearchCheck(input: PageScoreInput): PageScoreCheck {
  const base = {
    id: "seen_in_search",
    label: "Shows up in Google",
    group: "Can be found",
    weight: 8,
    basis: "data",
  } as const;
  const { search } = input;
  if (!search) return makeCheck({ ...base, points: null, summary: noSearch });
  const seen = search.impressions > 0;
  return makeCheck({
    ...base,
    points: seen ? 1 : 0,
    summary: seen
      ? `${search.impressions} impressions in the last 28 days.`
      : "No impressions in the last 28 days.",
    actions: seen
      ? []
      : [
          {
            title: "Find out why Google isn't showing this page",
            steps: [
              "Inspect the address in Search Console to see whether it is indexed.",
              "If it isn't, link to it from a page that already gets visits and add it to the sitemap.",
              "If it is, the page may not match any search; check its title and headings against a real query.",
            ],
            basis: "data",
          },
        ],
  });
}

export function ctrCheck(input: PageScoreInput): PageScoreCheck {
  const base = {
    id: "ctr",
    label: "Gets clicked for where it ranks",
    group: "Search results",
    weight: 8,
    basis: "data",
  } as const;
  const { search } = input;
  if (!search) return makeCheck({ ...base, points: null, summary: noSearch });
  if (search.impressions < MIN_IMPRESSIONS || search.position === null) {
    return makeCheck({
      ...base,
      points: null,
      summary: "Too few impressions in 28 days to judge clicks.",
    });
  }
  const actual = search.clicks / search.impressions;
  const expected = expectedCtr(search.position);
  const ratio = actual / expected;
  const points = clamp01(ratio / 0.8);
  return makeCheck({
    ...base,
    points,
    summary: `${(actual * 100).toFixed(1)}% of impressions click, against about ${(expected * 100).toFixed(1)}% usual at position ${search.position.toFixed(1)}.`,
    actions:
      points >= 0.75
        ? []
        : [
            {
              title: "Rewrite the title and description for the click",
              steps: [
                "Look at who ranks above and below you for the page's main query.",
                "Put the searcher's words first in the title and say what they get in the description.",
                "Check the result isn't pushed down by features such as ads, a map or answer boxes.",
              ],
              basis: "data",
            },
          ],
  });
}

export function momentumCheck(input: PageScoreInput): PageScoreCheck {
  const base = {
    id: "momentum",
    label: "Impressions holding up",
    group: "Search results",
    weight: 7,
    basis: "data",
  } as const;
  const { search } = input;
  if (!search) return makeCheck({ ...base, points: null, summary: noSearch });
  if (search.previousImpressions < MIN_IMPRESSIONS) {
    return makeCheck({
      ...base,
      points: null,
      summary: "Too few impressions in the 28 days before to compare.",
    });
  }
  const change =
    (search.impressions - search.previousImpressions) /
    search.previousImpressions;
  // Flat or growing is full marks; a fall of half or more scores nothing.
  const points = change >= 0 ? 1 : clamp01(1 + change / 0.5);
  const pct = Math.round(change * 100);
  return makeCheck({
    ...base,
    points,
    summary: `Impressions ${pct >= 0 ? "up" : "down"} ${Math.abs(pct)}% on the 28 days before.`,
    actions:
      points >= 0.75
        ? []
        : [
            {
              title: "Find what changed and recover it",
              steps: [
                "Compare the page's queries this month with last month in Search Console to see which ones fell.",
                "Check for a recent edit, a lost internal link or a competitor that now outranks you.",
                "Refresh the page against what ranks now, and log the change so you can read its effect.",
              ],
              basis: "data",
            },
          ],
  });
}

export function speedCheck(input: PageScoreInput): PageScoreCheck {
  const base = {
    id: "speed",
    label: "Loads fast on mobile",
    group: "Experience",
    weight: 6,
    basis: "google",
  } as const;
  const score = input.speed?.score ?? null;
  if (score === null) {
    return makeCheck({
      ...base,
      points: null,
      summary: "No PageSpeed run stored for this page.",
    });
  }
  // Google says good page experience helps but relevance wins, so 75 is full marks.
  const points = clamp01((score - 25) / 50);
  return makeCheck({
    ...base,
    points,
    summary: `PageSpeed mobile score ${score} out of 100.`,
    actions:
      points >= 1
        ? []
        : [
            {
              title: "Fix the biggest slowdowns PageSpeed lists",
              steps: [
                "Open the Page speed view for this page and work through its top three opportunities.",
                "Compress and size images first; they are the usual cause.",
              ],
              basis: "google",
            },
          ],
  });
}

export function fieldVitalsCheck(input: PageScoreInput): PageScoreCheck {
  const base = {
    id: "field_vitals",
    label: "Real visitors get a good experience",
    group: "Experience",
    weight: 4,
    basis: "google",
  } as const;
  const { speed } = input;
  const results: Array<[string, boolean]> = [];
  if (speed?.fieldLcpMs != null) {
    results.push(["Largest Contentful Paint", speed.fieldLcpMs <= 2500]);
  }
  if (speed?.fieldInpMs != null) {
    results.push(["Interaction to Next Paint", speed.fieldInpMs <= 200]);
  }
  if (speed?.fieldClsMilli != null) {
    results.push(["Layout shift", speed.fieldClsMilli <= 100]);
  }
  if (results.length === 0) {
    return makeCheck({
      ...base,
      points: null,
      summary: "Google has no real-visitor data for this page.",
    });
  }
  const failing = results.filter(([, ok]) => !ok).map(([name]) => name);
  return makeCheck({
    ...base,
    points: (results.length - failing.length) / results.length,
    summary:
      failing.length === 0
        ? "Real visitors get a good result on every Core Web Vital."
        : `Real visitors see a poor result on: ${failing.join(", ")}.`,
    actions:
      failing.length === 0
        ? []
        : [
            {
              title: `Improve ${failing.join(" and ")}`,
              steps: [
                "Core Web Vitals are the one page-experience signal Google says it uses directly.",
                "Use the PageSpeed opportunities for this page to find the cause, then re-run it.",
              ],
              basis: "google",
            },
          ],
  });
}

export function engagementCheck(input: PageScoreInput): PageScoreCheck {
  const base = {
    id: "engagement",
    label: "Visitors stay and engage",
    group: "Engagement",
    weight: 5,
    basis: "data",
  } as const;
  const { analytics } = input;
  if (!analytics) {
    return makeCheck({
      ...base,
      points: null,
      summary: "Analytics history isn't stored for this site yet.",
    });
  }
  if (analytics.sessions < MIN_SESSIONS) {
    return makeCheck({
      ...base,
      points: null,
      summary: "Too few visits in 28 days to judge.",
    });
  }
  const rate = analytics.engagedSessions / analytics.sessions;
  return makeCheck({
    ...base,
    points: clamp01((rate - 0.3) / 0.3),
    summary: `${Math.round(rate * 100)}% of ${analytics.sessions} visits were engaged.`,
    actions:
      rate >= 0.6
        ? []
        : [
            {
              title: "Make the first screen answer what the visitor came for",
              steps: [
                "Put the direct answer or the main action above the fold.",
                "Remove pop-ups and slow elements that delay it.",
                "Google says it can't see Analytics, so this is about visitors, not rank.",
              ],
              basis: "data",
            },
          ],
  });
}
