// Reviews a Business Profile against Google's guidance and the performance
// numbers, and says what to change. Pure: the service gathers the inputs.
// "basis" says how well backed each point is, like the rank findings:
//   google   - Google's own Business Profile guidelines
//   practice - common local SEO practice nobody has confirmed
//   data     - what this profile's own numbers show

import { GBP_DESCRIPTION_MAX_CHARS } from "../gbp";
import type { Finding } from "../local-seo-audit/types";
import type {
  GbpInsights,
  GbpLocation,
  GbpMetric,
  GbpSearchKeyword,
} from "./types";

export type CategoryCandidate = {
  /** The search that found them. */
  term: string;
  categories: Array<{ id: string; name: string }>;
};

export type ReviewInput = {
  location: GbpLocation;
  /** The keywords tracked on the grid for this business. */
  trackedKeywords: string[];
  insights: GbpInsights | null;
  searchKeywords: GbpSearchKeyword[];
  categoryCandidates: CategoryCandidate[];
  /** The newest post's time, null when there are none, undefined if unknown. */
  lastPostAt: string | null | undefined;
  now: Date;
};

const MIN_DESCRIPTION = 250;
const MIN_IMPRESSIONS = 100;
const LOW_ACTION_RATE = 0.02;
const DROP_SHARE = 0.2;
const WINDOW_DAYS = 28;
const STALE_POST_DAYS = 30;
const MAX_CATEGORY_FINDINGS = 3;
const IMPRESSION_METRICS: GbpMetric[] = [
  "BUSINESS_IMPRESSIONS_DESKTOP_MAPS",
  "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH",
  "BUSINESS_IMPRESSIONS_MOBILE_MAPS",
  "BUSINESS_IMPRESSIONS_MOBILE_SEARCH",
];
const ACTION_METRICS: GbpMetric[] = [
  "CALL_CLICKS",
  "WEBSITE_CLICKS",
  "BUSINESS_DIRECTION_REQUESTS",
];
const FILLER = new Set([
  "the",
  "and",
  "for",
  "near",
  "best",
  "top",
  "in",
  "of",
]);

function words(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 2 && !FILLER.has(w));
}

function sum(
  insights: GbpInsights,
  metrics: GbpMetric[],
  from: number,
  to: number,
): number {
  let total = 0;
  for (const metric of metrics) {
    const days = insights.daily[metric];
    total += days.slice(from, to).reduce((s, d) => s + d.value, 0);
  }
  return total;
}

type Draft = Omit<Finding, "keyword">;
const f = (d: Draft): Finding => ({ ...d, keyword: null });

function basicsFindings(input: ReviewInput): Finding[] {
  const { location: loc } = input;
  const out: Finding[] = [];
  if (!loc.primaryCategory) {
    out.push(
      f({
        id: "gbp:no_primary",
        severity: "high",
        basis: "google",
        title: "No primary category",
        evidence: "The profile has no primary category set.",
        steps: [
          "Choose the category that describes your core business. It is the strongest relevance signal on the profile.",
        ],
      }),
    );
  }

  if (!loc.website) {
    out.push(
      f({
        id: "gbp:no_website",
        severity: "high",
        basis: "google",
        title: "No website on the profile",
        evidence: "The website field is empty.",
        steps: [
          "Add the page you want local visitors to land on, usually the homepage or a location page.",
        ],
      }),
    );
  }
  if (!loc.phone) {
    out.push(
      f({
        id: "gbp:no_phone",
        severity: "medium",
        basis: "google",
        title: "No phone number",
        evidence: "No primary phone is set.",
        steps: ["Add a number that is answered during opening hours."],
      }),
    );
  }
  if (!loc.hasHours) {
    out.push(
      f({
        id: "gbp:no_hours",
        severity: "medium",
        basis: "google",
        title: "No opening hours",
        evidence: "No regular hours are set.",
        steps: ["Add hours, and special hours for holidays."],
      }),
    );
  }

  return out;
}

function descriptionFindings(input: ReviewInput): Finding[] {
  const { location: loc } = input;
  const out: Finding[] = [];
  const city = /,\s*([^,]+),\s*[^,]*$/.exec(loc.address ?? "")?.[1]?.trim();
  const desc = loc.description ?? "";
  if (!desc) {
    out.push(
      f({
        id: "gbp:no_description",
        severity: "high",
        basis: "google",
        title: "No business description",
        evidence: `The profile has no description. You can use up to ${GBP_DESCRIPTION_MAX_CHARS} characters.`,
        steps: [
          "Say what you do, who for and where, in plain words. Start with the most important thing, since only the first part shows without a tap.",
        ],
      }),
    );
  } else {
    if (desc.length < MIN_DESCRIPTION) {
      out.push(
        f({
          id: "gbp:short_description",
          severity: "medium",
          basis: "practice",
          title: "Description is short",
          evidence: `${desc.length} of ${GBP_DESCRIPTION_MAX_CHARS} characters used.`,
          steps: [
            "Add what you offer, how long you've been doing it and which areas you serve, in natural sentences.",
          ],
        }),
      );
    }
    if (/https?:\/\/|www\./i.test(desc)) {
      out.push(
        f({
          id: "gbp:description_link",
          severity: "medium",
          basis: "google",
          title: "Description contains a link",
          evidence:
            "Google's guidelines say not to put links in the description.",
          steps: ["Remove the link. The website field is where it belongs."],
        }),
      );
    }
    const letters = desc.replace(/[^A-Za-z]/g, "");
    const caps = letters.replace(/[^A-Z]/g, "").length;
    if (letters.length > 40 && caps / letters.length > 0.3) {
      out.push(
        f({
          id: "gbp:description_caps",
          severity: "low",
          basis: "google",
          title: "Description uses a lot of capitals",
          evidence: "Google's guidelines ask for no excessive capitalisation.",
          steps: ["Write it in normal sentence case."],
        }),
      );
    }
    const covered = new Set(
      words(
        `${desc} ${loc.primaryCategory?.name ?? ""} ${loc.additionalCategories.map((c) => c.name).join(" ")}`,
      ),
    );
    const missing = input.trackedKeywords.filter((k) => {
      const w = words(k);
      return w.some((x) => !covered.has(x));
    });
    if (missing.length) {
      out.push(
        f({
          id: "gbp:keywords_missing",
          severity: "medium",
          basis: "practice",
          title: "Tracked keywords aren't reflected in the profile text",
          evidence: `The description and categories don't use every word of: ${missing.slice(0, 5).join("; ")}.`,
          steps: [
            "Work these in where they are true and natural, in the description and services. Don't stuff the business name with them, Google treats that as a policy violation.",
          ],
        }),
      );
    }
    if (city && !desc.toLowerCase().includes(city.toLowerCase())) {
      out.push(
        f({
          id: "gbp:city_missing",
          severity: "low",
          basis: "practice",
          title: "City isn't in the description",
          evidence: `"${city}" appears in the address but not in the description.`,
          steps: ["Mention the city and the areas you serve once, naturally."],
        }),
      );
    }
  }

  return out;
}

function categoryFindings(input: ReviewInput): Finding[] {
  const { location: loc } = input;
  const out: Finding[] = [];
  const have = new Set([
    loc.primaryCategory?.id,
    ...loc.additionalCategories.map((c) => c.id),
  ]);
  const seen = new Set<string>();
  let shown = 0;
  for (const candidate of input.categoryCandidates) {
    for (const cat of candidate.categories) {
      if (shown >= MAX_CATEGORY_FINDINGS) break;
      if (have.has(cat.id) || seen.has(cat.id)) continue;
      seen.add(cat.id);
      shown += 1;
      out.push(
        f({
          id: `gbp:category:${cat.id}`,
          severity: "medium",
          basis: "google",
          title: `Consider the category "${cat.name}"`,
          evidence: `It matches the search "${candidate.term}" and isn't on the profile. Current: ${loc.primaryCategory?.name ?? "none"}${loc.additionalCategories.length ? ` plus ${loc.additionalCategories.map((c) => c.name).join(", ")}` : ""}.`,
          steps: [
            "Add it as an additional category only if you really offer that service. Keep the primary category for your main business.",
          ],
        }),
      );
    }
  }

  return out;
}

function performanceFindings(input: ReviewInput): Finding[] {
  const { location: loc } = input;
  const out: Finding[] = [];
  const insights = input.insights;
  if (insights) {
    const days = insights.daily.BUSINESS_IMPRESSIONS_MOBILE_SEARCH.length;
    const recentFrom = Math.max(0, days - WINDOW_DAYS);
    const priorFrom = Math.max(0, recentFrom - WINDOW_DAYS);
    const recentImp = sum(insights, IMPRESSION_METRICS, recentFrom, days);
    const priorImp = sum(insights, IMPRESSION_METRICS, priorFrom, recentFrom);
    const actions = sum(insights, ACTION_METRICS, recentFrom, days);
    if (recentImp >= MIN_IMPRESSIONS && actions / recentImp < LOW_ACTION_RATE) {
      out.push(
        f({
          id: "gbp:low_actions",
          severity: "medium",
          basis: "data",
          title: "People see the profile but rarely act",
          evidence: `${recentImp.toLocaleString()} views and ${actions.toLocaleString()} calls, website clicks and direction requests in the last ${WINDOW_DAYS} days (${((actions / recentImp) * 100).toFixed(1)}%).`,
          steps: [
            "Look at the first photo, the rating and the description as a stranger would.",
            "Add recent photos and a post with a clear call to action.",
          ],
        }),
      );
    }
    if (
      priorImp >= MIN_IMPRESSIONS &&
      recentImp < priorImp * (1 - DROP_SHARE)
    ) {
      out.push(
        f({
          id: "gbp:views_down",
          severity: "medium",
          basis: "data",
          title: "Profile views are down",
          evidence: `${recentImp.toLocaleString()} views in the last ${WINDOW_DAYS} days, against ${priorImp.toLocaleString()} in the ${WINDOW_DAYS} before.`,
          steps: [
            "Check whether the profile was edited, suspended or lost reviews, and what changed in your area.",
          ],
        }),
      );
    }
    if (loc.website && recentImp >= MIN_IMPRESSIONS) {
      const clicks = sum(insights, ["WEBSITE_CLICKS"], recentFrom, days);
      if (clicks === 0) {
        out.push(
          f({
            id: "gbp:no_website_clicks",
            severity: "medium",
            basis: "data",
            title: "No website clicks in the last 28 days",
            evidence: `The profile was viewed ${recentImp.toLocaleString()} times and nobody clicked the website.`,
            steps: [
              "Check that the website link works and opens a page that matches what the profile promises.",
            ],
          }),
        );
      }
    }
  }

  return out;
}

function termFindings(input: ReviewInput): Finding[] {
  const { location: loc } = input;
  const out: Finding[] = [];
  const desc = loc.description ?? "";
  const known = new Set(
    words(
      `${desc} ${input.trackedKeywords.join(" ")} ${loc.primaryCategory?.name ?? ""}`,
    ),
  );
  const unseen = input.searchKeywords
    .filter((k) => (k.impressions ?? 0) > 0)
    .filter((k) => words(k.keyword).every((w) => !known.has(w)))
    .slice(0, 5);
  if (unseen.length) {
    out.push(
      f({
        id: "gbp:new_terms",
        severity: "low",
        basis: "data",
        title: "People find you with terms you aren't tracking",
        evidence: `Google reports searches like: ${unseen.map((k) => `"${k.keyword}" (${k.impressions})`).join(", ")}.`,
        steps: [
          "Add the ones that matter to this business's keywords so the grid tracks them.",
        ],
      }),
    );
  }

  return out;
}

function postFindings(input: ReviewInput): Finding[] {
  const out: Finding[] = [];
  if (input.lastPostAt !== undefined) {
    const age = input.lastPostAt
      ? (input.now.getTime() - new Date(input.lastPostAt).getTime()) /
        86_400_000
      : null;
    if (age === null || age > STALE_POST_DAYS) {
      out.push(
        f({
          id: "gbp:no_recent_post",
          severity: "low",
          basis: "practice",
          title: age === null ? "No posts yet" : "No post in over a month",
          evidence:
            age === null
              ? "The profile has no posts."
              : `The newest post is ${Math.round(age)} days old.`,
          steps: [
            "Post something real every couple of weeks: an update, a job you finished, an answer to a question customers ask. Use the post tab here.",
          ],
        }),
      );
    }
  }
  return out;
}

export function reviewProfile(input: ReviewInput): Finding[] {
  return [
    ...basicsFindings(input),
    ...descriptionFindings(input),
    ...categoryFindings(input),
    ...performanceFindings(input),
    ...termFindings(input),
    ...postFindings(input),
  ];
}

const SEVERITY = { high: 0, medium: 1, low: 2 } as const;
export function sortFindings(findings: Finding[]): Finding[] {
  const copy = [...findings];
  copy.sort((a, b) => SEVERITY[a.severity] - SEVERITY[b.severity]);
  return copy;
}
