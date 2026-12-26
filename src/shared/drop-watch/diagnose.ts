import { pageKey } from "@/shared/page-key";
import type { TaskDraft } from "@/shared/seo-tasks/types";
import type { Drop } from "./detect";
import type { LostPage } from "./losers";

// Turns a drop into a job: what the free checks found on the page, in Google's
// index and in the change log. Pure, so every rule can be tested.

export type LivePage =
  | { state: "unread"; reason: string }
  | { state: "error"; status: number }
  | {
      state: "read";
      finalUrl: string;
      title: string | null;
      description: string | null;
      noindex: boolean;
      canonical: string | null;
      hasImage: boolean;
      brokenImages: string[];
      soldOut: boolean;
    };

export type DropSubject = {
  kind: "query" | "page" | "site";
  /** The search, the page key, or "" for the whole site. */
  name: string;
  url: string;
  /** The search to judge the page against. */
  query: string | null;
};

export type DropEvidence = {
  page: LivePage;
  /** Google's index verdict, or null when it couldn't be asked. */
  index: { indexed: boolean; state: string } | null;
  changes: Array<{ day: string; summary: string }>;
  /** Another page of the site that now shows for this search instead. */
  otherPage: string | null;
  /** Searches that lost the most, for a page or a site's worst page. */
  lostQueries: Array<{ query: string; clicks: number; expected: number }>;
  /** Searches that page has all but stopped showing for. */
  stoppedQueries: string[];
  /** For a site drop: the pages that lost the most. */
  lostPages: LostPage[];
  /** For a site drop: one page lost most of it, and `url` is that page. */
  mostlyOnePage: boolean;
};

type Finding = { problem: string; fix: string };

const FILLER = new Set("a an and for in is of on or the to with".split(" "));
const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 1 && !FILLER.has(w));
/** "sleeves" and "sleeve" are the same word here. */
const stem = (word: string) => word.replace(/(?<=.{3})(es|s)$/, "");

function pageFindings(subject: DropSubject, page: LivePage) {
  const broken: Finding[] = [];
  const weak: Finding[] = [];
  if (page.state === "error")
    broken.push({
      problem: `The page answers with an error (${page.status}).`,
      fix: "Bring the page back, or redirect it to the closest live page.",
    });
  if (page.state !== "read") return { broken, weak };
  if (pageKey(page.finalUrl) !== pageKey(subject.url))
    broken.push({
      problem: `The page now redirects to ${page.finalUrl}.`,
      fix: "Remove the redirect if it wasn't meant, or point internal links at the new page.",
    });
  if (page.noindex)
    broken.push({
      problem: "The page tells Google not to index it (noindex).",
      fix: "Remove the noindex setting and ask Google to index the page again.",
    });
  if (page.canonical && pageKey(page.canonical) !== pageKey(page.finalUrl))
    broken.push({
      problem: `The page names another page as the main version: ${page.canonical}.`,
      fix: "Set the canonical address to this page.",
    });
  if (page.soldOut)
    broken.push({
      problem: "The product shows as out of stock.",
      fix: "Restock it, or link to the closest product that is in stock.",
    });
  if (!page.title)
    broken.push({
      problem: "The page has no title.",
      fix: "Write a title that opens with what people search for.",
    });
  if (page.brokenImages.length > 0)
    broken.push({
      problem: `${page.brokenImages.length === 1 ? "An image is" : `${page.brokenImages.length} images are`} missing: ${page.brokenImages.join(", ")}.`,
      fix: "Upload the missing images again.",
    });
  if (!page.hasImage)
    weak.push({
      problem: "The page has no image.",
      fix: "Add a clear main image with a short description.",
    });
  if (page.title && subject.query) {
    const inTitle = new Set(wordsOf(page.title).map(stem));
    const missing = wordsOf(subject.query).filter((w) => !inTitle.has(stem(w)));
    if (missing.length > 0)
      weak.push({
        problem: `The title "${page.title}" doesn't mention "${missing.join(" ")}".`,
        fix: `Work "${subject.query}" into the title if it describes the page.`,
      });
  }
  if (!page.description)
    weak.push({
      problem: "The page has no meta description.",
      fix: "Write one that says what the page offers and why to click.",
    });
  return { broken, weak };
}

/** What the numbers alone say happened. */
function patternOf(
  drop: Drop,
  stopped: string[],
): "gone" | "rank" | "stopped" | "demand" | "ctr" {
  if (drop.position === null || drop.usualPosition === null) return "gone";
  if (drop.position - drop.usualPosition >= 2) return "rank";
  if (stopped.length > 0) return "stopped";
  return drop.impressions < drop.expectedImpressions * 0.75 ? "demand" : "ctr";
}

const PATTERN = {
  gone: "It stopped showing in Google.",
  rank: "It slipped down the results.",
  stopped: "Google hardly shows it any more for some of its searches.",
  demand:
    "It holds its spot, but fewer people saw it. That is often a quieter week for the search itself.",
  ctr: "It shows as often and as high as before, but fewer people click.",
} as const;

const spot = (position: number | null) =>
  position === null ? "not shown" : position.toFixed(1);
const pathOfKey = (key: string) => key.replace(/^[^/]+/, "") || "/";
const count = (n: number) => Math.round(n).toLocaleString("en-US");

/** The request a person approves. Only this exact text starts the paid look, so
 *  approving something an agent wrote over it never spends money. */
export const paidLookRequest = (query: string) =>
  `The free checks don't explain this drop. The next step is one paid look at Google's live results for "${query}", to see who is above you now. It costs less than 1 US cent on your DataForSEO account. If you approve, the results show up in this task within about 10 minutes.`;

/**
 * The job for one drop, or null when the only explanation is that fewer people
 * searched. `paidCheck` is set when the free checks found nothing: the next
 * step costs money, so a person has to agree to it.
 */
export function dropTask(
  key: string,
  subject: DropSubject,
  drop: Drop,
  evidence: DropEvidence,
): { draft: TaskDraft; paidCheck: string | null } | null {
  const { broken, weak } = pageFindings(subject, evidence.page);
  if (evidence.index && !evidence.index.indexed)
    broken.push({
      problem: `Google doesn't have the page in its index: ${evidence.index.state}.`,
      fix: "Fix what Google reports, then request indexing in Search Console.",
    });
  if (evidence.otherPage)
    broken.push({
      problem: `Google now shows ${evidence.otherPage} for this search instead.`,
      fix: "Decide which page should win, and link to it from the other one.",
    });
  const pattern = patternOf(drop, evidence.stoppedQueries);
  const explained = broken.length > 0 || evidence.changes.length > 0;
  if (pattern === "demand" && !explained && subject.kind !== "site")
    return null;

  const label =
    subject.kind === "query"
      ? `"${subject.name}"`
      : subject.kind === "page"
        ? pathOfKey(subject.name)
        : "The whole site";
  const mostly = evidence.mostlyOnePage
    ? pathOfKey(pageKey(subject.url) ?? subject.url)
    : null;
  const findings = [...broken, ...weak];
  const query = subject.query;
  return {
    draft: {
      key,
      category: broken.length > 0 ? "technical" : "onpage",
      type: "search_drop",
      source: "watch",
      title:
        drop.kind === "clicks"
          ? `${label} lost clicks 3 days running${mostly ? `, mostly on ${mostly}` : ""}`
          : `${label} fell in Google 3 days running`,
      detail: `${mostly ? `Most of the lost clicks are from one page, ${mostly}. ` : ""}${PATTERN[pattern]} ${
        broken[0]?.problem ??
        (evidence.changes.length > 0
          ? "The site was edited just before, so start there."
          : "The free checks found nothing broken.")
      }`,
      steps: [
        ...broken.map((f) => f.fix),
        ...(evidence.changes.length > 0
          ? ["Look at the edits listed below and undo the one that hurt."]
          : []),
        ...weak.map((f) => f.fix),
        ...(findings.length === 0 && evidence.changes.length === 0
          ? ["Search for it on your phone and compare the pages above yours."]
          : []),
      ],
      evidence: [
        `${drop.firstDay} to ${drop.lastDay}: ${count(drop.clicks)} clicks, where those weekdays usually bring ${count(drop.expectedClicks)}.`,
        `Average spot ${spot(drop.position)}, usually ${spot(drop.usualPosition)}.`,
        ...evidence.lostPages.map(
          (p) =>
            `${pathOfKey(p.page)}: ${count(p.clicks)} clicks, usually ${count(p.expected)}.`,
        ),
        ...(evidence.stoppedQueries.length > 0
          ? [
              `Hardly shows any more for ${evidence.stoppedQueries.map((q) => `"${q}"`).join(", ")}.`,
            ]
          : []),
        ...findings.map((f) => f.problem),
        ...evidence.changes.map((c) => `Edited ${c.day}: ${c.summary}`),
        ...evidence.lostQueries.map(
          (q) =>
            `"${q.query}": ${count(q.clicks)} clicks, usually ${count(q.expected)}.`,
        ),
        ...(evidence.page.state === "unread"
          ? [`The page couldn't be read: ${evidence.page.reason}`]
          : []),
      ],
      expect:
        "Clicks and position return to normal. The task closes itself when they do.",
      url: subject.url,
      query,
      priority: broken.length > 0 ? 95 : 85,
      estClicks: Math.round(((drop.expectedClicks - drop.clicks) / 3) * 28),
    },
    paidCheck:
      !explained && query && pattern !== "demand"
        ? paidLookRequest(query)
        : null,
  };
}
