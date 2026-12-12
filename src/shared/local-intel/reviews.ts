import type { GbpReview } from "@/shared/gbp/types";
import type { TaskDraft } from "@/shared/seo-tasks/types";
import { draftOf, type LocalScope } from "./taskKit";

// What a Business Profile's reviews say about it. Reviews are a ranking input
// (Google counts them under prominence) and the most trusted thing a searcher
// sees, so the questions are: how many, how recent, how good, and are we
// answering them.

export type Review = GbpReview;

export type ReviewStats = {
  total: number;
  average: number | null;
  distribution: [number, number, number, number, number];
  last30: number;
  last90: number;
  last365: number;
  /** Reviews with a written comment, as a share of all of them. */
  withText: number;
  /** Share of reviews that have an owner reply, 0 to 1. */
  responseRate: number | null;
  unanswered: Review[];
  /** Low-star reviews nobody has answered, the ones that cost the most. */
  unansweredLow: Review[];
  /** How many reviews mention each term we looked for. */
  mentions: Array<{ term: string; count: number }>;
  /** Days since the newest review, or null when there are none. */
  daysSinceLast: number | null;
};

const DAY = 86_400_000;
const LOW_STARS = 3;

function mentionsOf(terms: string[], reviews: Review[]) {
  const seen = new Set<string>();
  const out: ReviewStats["mentions"] = [];
  for (const raw of terms) {
    const term = raw.trim().toLowerCase();
    if (!term || seen.has(term)) continue;
    seen.add(term);
    const count = reviews.filter((r) =>
      r.comment.toLowerCase().includes(term),
    ).length;
    out.push({ term: raw.trim(), count });
  }
  return out;
}

/**
 * `terms` are the keywords and place names worth seeing in reviews. Reviews
 * that say "great IVF clinic in Navrangpura" help for the same reason a page
 * that says it does.
 */
export function analyzeReviews(input: {
  reviews: Review[];
  terms: string[];
  now: Date;
}): ReviewStats {
  const { reviews, now } = input;
  const distribution: ReviewStats["distribution"] = [0, 0, 0, 0, 0];
  let sum = 0;
  let last30 = 0;
  let last90 = 0;
  let last365 = 0;
  let withText = 0;
  let replied = 0;
  let newest: number | null = null;
  for (const r of reviews) {
    const star = Math.min(5, Math.max(1, Math.round(r.stars)));
    distribution[star - 1] = (distribution[star - 1] ?? 0) + 1;
    sum += star;
    const age = (now.getTime() - new Date(r.createdAt).getTime()) / DAY;
    if (age <= 30) last30 += 1;
    if (age <= 90) last90 += 1;
    if (age <= 365) last365 += 1;
    if (r.comment.trim()) withText += 1;
    if (r.repliedAt) replied += 1;
    const t = new Date(r.createdAt).getTime();
    if (newest === null || t > newest) newest = t;
  }
  const unanswered = reviews.filter((r) => !r.repliedAt);
  unanswered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return {
    total: reviews.length,
    average: reviews.length
      ? Math.round((sum / reviews.length) * 100) / 100
      : null,
    distribution,
    last30,
    last90,
    last365,
    withText: reviews.length ? withText / reviews.length : 0,
    responseRate: reviews.length ? replied / reviews.length : null,
    unanswered,
    unansweredLow: unanswered.filter((r) => r.stars <= LOW_STARS),
    mentions: mentionsOf(input.terms, reviews),
    daysSinceLast:
      newest === null ? null : Math.floor((now.getTime() - newest) / DAY),
  };
}

const RESPONSE_TARGET = 0.8;
const STALE_DAYS = 45;
const TEXT_TARGET = 0.5;

/** Tasks from what the reviews show. */
export function reviewTasks(
  scope: LocalScope,
  stats: ReviewStats,
): TaskDraft[] {
  if (stats.total === 0) return [];
  const out: TaskDraft[] = [];
  if (stats.unansweredLow.length > 0) {
    out.push(
      draftOf(scope, {
        id: "reviews:reply-low",
        type: "local-reviews",
        source: "reviews",
        title: `Reply to ${stats.unansweredLow.length} low-rated ${stats.unansweredLow.length === 1 ? "review" : "reviews"}`,
        detail:
          "Low-star reviews nobody has answered. Searchers read how a business handles complaints.",
        priority: 76,
        steps: [
          "Answer in the owner's name, within a day if you can. Thank them, say sorry for what went wrong in plain words, and offer a way to put it right offline.",
          "Don't argue or explain at length in public. Don't include personal details about the customer.",
          "If a review breaks Google's rules (spam, off-topic, a conflict of interest), flag it for removal from the profile.",
        ],
        evidence: stats.unansweredLow
          .slice(0, 5)
          .map(
            (r) =>
              `${r.stars} star, ${r.createdAt.slice(0, 10)}${r.comment ? `: ${r.comment.slice(0, 120)}` : ""}`,
          ),
        expect: "No low-star review is left without a reply.",
      }),
    );
  }
  if (
    stats.responseRate !== null &&
    stats.responseRate < RESPONSE_TARGET &&
    stats.unanswered.length > 0
  ) {
    out.push(
      draftOf(scope, {
        id: "reviews:reply-rate",
        type: "local-reviews",
        source: "reviews",
        title: `Answer the ${stats.unanswered.length} reviews with no reply`,
        detail: `Only ${Math.round(stats.responseRate * 100)}% of reviews have a reply.`,
        priority: 52,
        steps: [
          "Reply to the newest first, then work back. A short, specific reply beats a long generic one.",
          "Say what they came for and the area naturally, once. Don't repeat the same wording on every reply.",
          "Make replying part of someone's weekly routine so it doesn't pile up again.",
        ],
        evidence: [
          `${stats.unanswered.length} of ${stats.total} reviews have no reply.`,
        ],
        expect: "Reply rate is above 80% on the next read.",
      }),
    );
  }
  if (stats.daysSinceLast !== null && stats.daysSinceLast > STALE_DAYS) {
    out.push(
      draftOf(scope, {
        id: "reviews:stale",
        type: "local-reviews",
        source: "reviews",
        title: "No new reviews in over a month",
        detail: `The newest review is ${stats.daysSinceLast} days old. Fresh reviews tell searchers, and Google, that the business is active.`,
        priority: 58,
        steps: [
          "Ask every customer you serve this week for a review, with your review link in a WhatsApp message from the person they dealt with.",
          "Put the link on invoices, receipts and a QR code at the counter.",
        ],
        evidence: [`${stats.last90} reviews in the last 90 days.`],
        expect: "At least a few new reviews every month.",
      }),
    );
  }
  if (stats.total >= 10 && stats.withText < TEXT_TARGET) {
    out.push(
      draftOf(scope, {
        id: "reviews:text",
        type: "local-reviews",
        source: "reviews",
        title: "Ask for written reviews, not just stars",
        detail: `Only ${Math.round(stats.withText * 100)}% of reviews have any text. Written reviews carry the words searchers use.`,
        priority: 36,
        steps: [
          "When you ask, say what would help: what they came for, and what they liked.",
          "Never write reviews for people or offer something in return for them.",
        ],
        evidence: [`${Math.round(stats.withText * 100)}% have a comment.`],
        expect: "More reviews that describe the service.",
      }),
    );
  }
  return out;
}

/** A starting point for a reply. It's a suggestion: the owner sends it, in their words. */
export function replyStarter(review: Review, businessName: string): string {
  const name = review.reviewer?.split(" ")[0];
  const hello = name ? `Hi ${name},` : "Hello,";
  if (review.stars >= 4)
    return `${hello} thank you for taking the time to write this. It means a lot to the whole team at ${businessName}. We'd love to see you again.`;
  if (review.stars === 3)
    return `${hello} thanks for the honest feedback. We want every visit to be a 5, so we'd like to hear what we missed. Could you call us or message us so we can put it right?`;
  return `${hello} we're sorry this wasn't the experience we aim for. We'd like to understand what happened and put it right. Please contact us directly so we can look into it properly.`;
}
