import type { Finding } from "@/shared/local-seo-audit/types";
import type { League, SectorLead } from "./competitors";
import type { KeywordDiagnosis } from "./diagnose";
import {
  draftOf,
  taskFromFinding,
  type LocalScope,
  type LocalTasks,
} from "./taskKit";
import type { TaskDraft, TaskSource } from "@/shared/seo-tasks/types";

// The local tasks that come from the map scans themselves: one for each
// keyword the diagnosis says is held back, plus the location-wide ones
// (a weak side of the map, a rival that's collecting reviews faster).

const DROP_POINTS = 10;
const MAX_NAMED_SIDES = 3;
const MIN_LOST_SPOTS = 2;
const PACE_MARGIN = 1.5;
const PACE_FLOOR = 2;

function rivalLine(d: KeywordDiagnosis): string[] {
  return d.rivals.map(
    (r) =>
      `${r.title}: top 3 on ${r.top3} spots${r.reviews === null ? "" : `, ${r.reviews} reviews`}${r.rating === null ? "" : `, rated ${r.rating.toFixed(1)}`}.`,
  );
}

function relevanceTask(scope: LocalScope, d: KeywordDiagnosis): TaskDraft {
  const missing = d.metrics.found === 0;
  return draftOf(scope, {
    id: `relevance:${d.keyword}`,
    type: "local-relevance",
    source: "local",
    title: `Make the listing match "${d.keyword}"`,
    detail: d.relevance.evidence,
    query: d.keyword,
    priority: missing ? 92 : 85,
    steps: [
      `Check the primary category is the one that describes "${d.keyword}" most directly. Look at what the businesses ranking top 3 use as their primary category and match it if it's true for you.`,
      `Add the matching secondary categories, only ones that really apply.`,
      `Add "${d.keyword}" as a service or product on the profile, with a short plain description of what you do.`,
      `Say it in the business description in natural words. Don't put it in the business name: that breaks Google's guidelines and can get the listing suspended.`,
      `Make sure the website has a page that is about "${d.keyword}" and link to it from the profile.`,
      `Ask your next few customers to mention the service in their reviews, in their own words.`,
    ],
    evidence: [d.relevance.evidence, ...rivalLine(d)],
    expect: `The business shows at the centre of the map for "${d.keyword}" on the next check.`,
  });
}

function prominenceTask(scope: LocalScope, d: KeywordDiagnosis): TaskDraft {
  const mine = d.own?.reviews;
  return draftOf(scope, {
    id: `prominence:${d.keyword}`,
    type: "local-prominence",
    source: "local",
    title: `Close the review gap for "${d.keyword}"`,
    detail: d.prominence.evidence,
    query: d.keyword,
    priority: d.verdict === "prominence" ? 72 : 48,
    steps: [
      "Send your Google review link to every customer you served this week: a short WhatsApp or SMS from the person they dealt with works better than a mass email.",
      "Reply to every review, new and old, in the owner's voice. Mention the service and the area naturally, once.",
      "Ask for photos along with the review. Profiles with fresh customer photos look active.",
      "Never buy reviews or gate them (asking only happy customers). Google removes them, and can penalise the profile.",
      mine === null || mine === undefined
        ? "Check the review count again after the next scan."
        : `Aim for the rivals' level over the next quarter. You're at ${mine} reviews now.`,
    ],
    evidence: [d.prominence.evidence, ...rivalLine(d)],
    expect:
      "Review count and rating move toward the rivals' level, and the top-3 share rises on the next check.",
  });
}

function distanceTask(scope: LocalScope, d: KeywordDiagnosis): TaskDraft {
  return draftOf(scope, {
    id: `distance:${d.keyword}`,
    type: "local-distance",
    source: "local",
    title: `Extend how far "${d.keyword}" reaches`,
    detail: d.distance.evidence,
    query: d.keyword,
    priority: 50,
    steps: [
      "Find the neighbourhoods where the score drops on the map and check you really serve them.",
      "For each one, add a section or page on the website that is about serving that area: real addresses served, travel times, local examples. No copy-pasted pages with only the place name swapped.",
      "Add those places to the profile's service area if the business is a service-area business.",
      "Get listed or mentioned by local sites in those areas: associations, local news, community pages.",
      "Post to the profile about work done in those areas.",
    ],
    evidence: [
      d.distance.evidence,
      `Covers ${Math.round(d.metrics.coverage * 100)}% of the map; top 3 on ${Math.round(d.metrics.top3Share * 100)}%.`,
    ],
    expect: `Coverage for "${d.keyword}" grows on the outer rings on the next check.`,
  });
}

function dropTask(scope: LocalScope, d: KeywordDiagnosis): TaskDraft | null {
  if (d.change === null || d.change > -DROP_POINTS) return null;
  return draftOf(scope, {
    id: `drop:${d.keyword}`,
    type: "local-drop",
    source: "local",
    title: `Find out why "${d.keyword}" fell ${Math.abs(d.change)} points`,
    detail: `The map score for "${d.keyword}" went down ${Math.abs(d.change)} points since the check before.`,
    query: d.keyword,
    priority: 78,
    steps: [
      "Open the profile and check nothing is pending, suspended or edited by someone else (Google lets anyone suggest edits).",
      "Compare the Competitors tab with the last check: did a new listing appear, or did a rival gain reviews?",
      "Look at the latest reviews: any flagged, removed or negative run?",
      "Check the business hours, category and address still read the way you set them.",
      "If nothing explains it, run another check in a week before changing anything: local results move around.",
    ],
    evidence: [`Score is ${d.metrics.score} now.`],
    expect: "The score recovers on the next check, or the cause is found.",
  });
}

function sectorsTask(
  scope: LocalScope,
  sectors: SectorLead[],
): TaskDraft | null {
  const lost = sectors.filter((s) => s.ownTop3 === 0 && s.leader);
  // One spot on its own is noise. A side needs a couple of spots to count.
  if (lost.reduce((sum, s) => sum + s.cells, 0) < MIN_LOST_SPOTS) return null;
  const named = lost
    .slice(0, MAX_NAMED_SIDES)
    .map((s) => s.sector)
    .join(", ");
  return draftOf(scope, {
    id: "sectors",
    type: "local-sectors",
    source: "local",
    title: `Win back the ${named} side of the map`,
    detail: `Not in the top 3 anywhere on the ${named} side. Rivals hold it.`,
    priority: 58,
    steps: [
      "Check the business really serves that side, and how far it is: distance is a big part of local ranking.",
      "Look at who holds it (below) and compare their profile: categories, photos, services, reviews.",
      "Build the area into the website and the profile (service pages, service area, posts).",
      "Ask customers from that side for reviews that name their neighbourhood.",
    ],
    evidence: lost.map(
      (s) =>
        `${s.sector}: ${s.leader?.title ?? "someone else"} holds ${s.leader?.top3 ?? 0} top-3 spots.`,
    ),
    expect: "Top-3 spots appear on that side of the map on the next check.",
  });
}

function paceTask(scope: LocalScope, league: League): TaskDraft | null {
  const mine = league.own.reviewPace ?? 0;
  let fastest: (typeof league.rivals)[number] | undefined;
  for (const r of league.rivals) {
    if (r.reviewPace === null || (r.versus?.takeovers ?? 0) === 0) continue;
    if (!fastest || r.reviewPace > (fastest.reviewPace ?? 0)) fastest = r;
  }
  const theirs = fastest?.reviewPace ?? 0;
  if (!fastest || theirs < PACE_FLOOR || theirs < mine * PACE_MARGIN)
    return null;
  return draftOf(scope, {
    id: "review-pace",
    type: "local-review-pace",
    source: "local",
    title: `${fastest.title} is gaining reviews faster than you`,
    detail: `${fastest.title} is adding about ${theirs} reviews a month. You're adding about ${mine}.`,
    priority: 62,
    steps: [
      "Make asking for a review part of how the job closes, with a named person owning it.",
      "Put the review link where customers already look: invoice, receipt, WhatsApp follow-up, a QR at the counter.",
      "Track the number each month so the gap is visible.",
    ],
    evidence: [
      `${fastest.title} holds the top 3 where you don't on ${fastest.versus?.takeovers ?? 0} spots.`,
    ],
    expect: "Your monthly review pace matches theirs by the next quarter.",
  });
}

export type ScanTaskInput = {
  scope: LocalScope;
  diagnoses: KeywordDiagnosis[];
  league: League | null;
  sectors: SectorLead[];
  siteFindings: Finding[] | null;
  gbpFindings: Finding[] | null;
  /** More drafts from the other modules (reviews, citations and so on). */
  extra: TaskDraft[];
  extraSources: TaskSource[];
};

export function generateLocalTasks(input: ScanTaskInput): LocalTasks {
  const drafts: TaskDraft[] = [];
  for (const d of input.diagnoses) {
    if (d.verdict === "relevance") drafts.push(relevanceTask(input.scope, d));
    if (d.prominence.status === "weak")
      drafts.push(prominenceTask(input.scope, d));
    if (d.verdict === "distance") drafts.push(distanceTask(input.scope, d));
    const drop = dropTask(input.scope, d);
    if (drop) drafts.push(drop);
  }
  const sides = sectorsTask(input.scope, input.sectors);
  if (sides) drafts.push(sides);
  const pace = input.league ? paceTask(input.scope, input.league) : null;
  if (pace) drafts.push(pace);
  for (const f of input.gbpFindings ?? [])
    drafts.push(taskFromFinding(input.scope, "gbp", f));
  for (const f of input.siteFindings ?? [])
    drafts.push(taskFromFinding(input.scope, "web", f));
  drafts.push(...input.extra);

  const seen = new Set<string>();
  const unique = drafts.filter((d) =>
    seen.has(d.key) ? false : (seen.add(d.key), true),
  );
  unique.sort((a, b) => b.priority - a.priority);

  const sources = new Set<TaskSource>(input.extraSources);
  if (input.diagnoses.length > 0) sources.add("local");
  if (input.gbpFindings) sources.add("gbp");
  if (input.siteFindings) sources.add("web");
  return {
    drafts: unique,
    detectedKeys: unique.map((d) => d.key),
    completeSources: [...sources],
  };
}
