// The scorecard checks that read activity: reviews, replies, posts, photos
// and the NAP match. These move week to week, so they're what to chase after
// the profile text is fixed.

import { compareNap } from "./nap";
import type { ScoreCheck, ScoreInput } from "./scoreTypes";
import { daysSince, newestOf } from "./text";

const GOOD_REVIEWS = 50;
const FRESH_REVIEW_DAYS = 30;
const GOOD_PHOTOS = 20;
const POST_WINDOW_DAYS = 90;
const GOOD_POSTS = 6;
const LOW_STARS = 3;

function ago(days: number | null): string {
  if (days === null) return "never";
  if (days === 0) return "today";
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

export function reviewsCheck(input: ScoreInput): ScoreCheck {
  const base = { id: "reviews" as const, label: "Reviews", weight: 16 };
  const data = input.reviews;
  if (!data)
    return {
      ...base,
      points: null,
      summary: "Reviews couldn't be read.",
      actions: [],
    };
  const total = data.totalReviews ?? data.reviews.length;
  const rating = data.averageRating;
  const newest = newestOf(data.reviews.map((r) => r.createdAt));
  const age = daysSince(newest, input.now);
  const countPart = Math.min(total / GOOD_REVIEWS, 1);
  let ratingPart = 0;
  if (rating !== null)
    ratingPart =
      rating >= 4.5 ? 1 : rating >= 4 ? 0.7 : rating >= 3.5 ? 0.35 : 0;
  let freshPart = 0;
  if (age !== null)
    freshPart =
      age <= FRESH_REVIEW_DAYS ? 1 : age <= 90 ? 0.65 : age <= 180 ? 0.3 : 0;
  const actions: ScoreCheck["actions"] = [];
  if (total < GOOD_REVIEWS)
    actions.push({
      title: `Get more reviews (${total} so far)`,
      basis: "practice",
      steps: [
        "Ask every happy customer on the day, with the direct review link in a WhatsApp message or on the invoice.",
        "Reviews that say what the service was, in the customer's own words, help most. Don't script them or offer anything in return, Google bans both.",
      ],
    });
  if (age === null || age > FRESH_REVIEW_DAYS)
    actions.push({
      title: "Keep reviews coming in steadily",
      basis: "practice",
      steps: [
        `The newest review is from ${ago(age)}. Review recency and a steady flow are rated among the strongest local signals. A few a month beats a burst.`,
      ],
    });
  if (rating !== null && rating < 4.5)
    actions.push({
      title: `Raise the rating (${rating.toFixed(1)})`,
      basis: "practice",
      steps: [
        "Answer the low ones politely and fix what's fixable. A better rating comes mostly from asking more of the satisfied customers.",
      ],
    });
  return {
    ...base,
    points: 0.4 * countPart + 0.3 * ratingPart + 0.3 * freshPart,
    summary: `${total} reviews${rating === null ? "" : `, ${rating.toFixed(1)} stars`}. Newest ${ago(age)}.`,
    actions,
  };
}

export function repliesCheck(input: ScoreInput): ScoreCheck {
  const base = { id: "replies" as const, label: "Review replies", weight: 8 };
  const reviews = input.reviews?.reviews ?? [];
  if (!input.reviews || reviews.length === 0)
    return {
      ...base,
      points: null,
      summary: input.reviews
        ? "No reviews to reply to yet."
        : "Reviews couldn't be read.",
      actions: [],
    };
  const open = reviews.filter((r) => r.repliedAt === null);
  const openLow = open.filter((r) => r.stars <= LOW_STARS);
  const done = reviews.length - open.length;
  let points = done / reviews.length;
  if (openLow.length > 0) points = Math.min(points, 0.7);
  const actions: ScoreCheck["actions"] = [];
  if (open.length > 0)
    actions.push({
      title: `Reply to ${open.length} review${open.length === 1 ? "" : "s"}`,
      basis: "practice",
      steps: [
        openLow.length
          ? `Start with the ${openLow.length} at ${LOW_STARS} stars or below: thank them, own what went wrong, offer to fix it offline.`
          : "Thank each person by name and mention the service they used.",
        "Replies are public and count as engagement. Keep them human and short, and use the service or area name only where it's natural.",
      ],
    });
  return {
    ...base,
    points,
    summary: `${done} of ${reviews.length} recent reviews have a reply.`,
    actions,
  };
}

export function postsCheck(input: ScoreInput): ScoreCheck {
  const base = { id: "posts" as const, label: "Posts", weight: 6 };
  if (!input.posts)
    return {
      ...base,
      points: null,
      summary: "Posts couldn't be read.",
      actions: [],
    };
  const dates = input.posts.flatMap((p) => (p.createdAt ? [p.createdAt] : []));
  const newest = newestOf(dates);
  const age = daysSince(newest, input.now);
  const recent = dates.filter(
    (d) => (daysSince(d, input.now) ?? Infinity) <= POST_WINDOW_DAYS,
  ).length;
  let agePart = 0.1;
  if (age === null) agePart = 0;
  else if (age <= 7) agePart = 1;
  else if (age <= 14) agePart = 0.85;
  else if (age <= 30) agePart = 0.6;
  else if (age <= 60) agePart = 0.3;
  const points = 0.7 * agePart + 0.3 * Math.min(recent / GOOD_POSTS, 1);
  return {
    ...base,
    points,
    summary: `Last post ${ago(age)}. ${recent} in the last ${POST_WINDOW_DAYS} days.`,
    actions:
      age === null || age > 14
        ? [
            {
              title: age === null ? "Start posting" : "Post something new",
              basis: "practice",
              steps: [
                "One real update every week or two: a finished job, an offer, an answer to a question customers ask. Add a clear button. Posts rank low as a signal but they do change how people see the profile.",
              ],
            },
          ]
        : [],
  };
}

export function mediaCheck(input: ScoreInput): ScoreCheck {
  const base = { id: "media" as const, label: "Photos and video", weight: 8 };
  const media = input.media;
  if (!media)
    return {
      ...base,
      points: null,
      summary: "Photos couldn't be read.",
      actions: [],
    };
  const age = daysSince(media.latestAt, input.now);
  let fresh = 0;
  if (age !== null)
    fresh = age <= 30 ? 1 : age <= 90 ? 0.65 : age <= 180 ? 0.3 : 0;
  const points =
    0.5 * Math.min(media.photos / GOOD_PHOTOS, 1) +
    0.3 * fresh +
    0.2 * (media.videos > 0 ? 1 : 0);
  const actions: ScoreCheck["actions"] = [];
  if (media.photos < GOOD_PHOTOS)
    actions.push({
      title: `Add photos (${media.photos} so far)`,
      basis: "practice",
      steps: [
        "Real photos of the place, the team and finished work. Cover, logo, outside, inside, and the work itself.",
        "A smaller set of good, honest photos beats a pile of stock. Skip AI-made images, they're a flagged risk.",
      ],
    });
  if (age === null || age > 30)
    actions.push({
      title: "Upload something recent",
      basis: "practice",
      steps: [
        `Newest upload: ${ago(age)}. Practitioners rate photo recency highly. A few new ones each month is enough.`,
      ],
    });
  if (media.videos === 0)
    actions.push({
      title: "Add a short video",
      basis: "practice",
      steps: [
        "A 20 to 30 second walk-through of the place or a job in progress.",
      ],
    });
  return {
    ...base,
    points,
    summary: `${media.photos} photos, ${media.videos} videos. Newest ${ago(age)}.`,
    actions,
  };
}

export function napCheck(input: ScoreInput): ScoreCheck {
  const base = { id: "nap" as const, label: "NAP consistency", weight: 12 };
  const rows = compareNap(input.location, input.siteText, input.citations);
  if (rows.length === 0)
    return {
      ...base,
      points: null,
      summary:
        "Nothing to compare against yet (website unreadable, no listings logged).",
      actions: [],
    };
  const bad = rows.filter((r) => !r.ok);
  const sources = new Set(rows.map((r) => r.source));
  const actions: ScoreCheck["actions"] = bad.map((r) => ({
    title: `${r.source}: ${r.field} doesn't match the profile`,
    basis: "practice",
    steps: [
      r.shown
        ? `It shows "${r.shown}". Make it match the profile exactly, including abbreviations.`
        : `The ${r.field} on the profile wasn't found on the homepage. Put it in the footer or contact section, written the same way.`,
    ],
  }));
  return {
    ...base,
    points: (rows.length - bad.length) / rows.length,
    summary: `${rows.length - bad.length} of ${rows.length} checks match across ${[...sources].join(", ")}.`,
    actions,
  };
}
