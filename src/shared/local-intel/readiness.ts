import type { ReviewStats } from "./reviews";

// A plain checklist for "would an AI assistant find and trust this business
// when someone asks it for a local recommendation". Assistants lean on the
// same things people do: a complete profile, recent reviews, the same details
// everywhere, and a site that says what the business does and where.

export type ReadinessStatus = "ok" | "todo" | "unknown";

export type ReadinessItem = {
  id: string;
  label: string;
  status: ReadinessStatus;
  detail: string;
};

const MIN_RECENT_REVIEWS = 3;
const MIN_REPLY_RATE = 0.8;
const MIN_LISTINGS = 5;

export function aiReadiness(input: {
  /** Null when the profile isn't linked or couldn't be read. */
  highProfileFindings: number | null;
  reviews: ReviewStats | null;
  /** Listings marked present, and details that disagree. Null before setup loads. */
  listings: { present: number; mismatches: number } | null;
  /** High-severity findings from the website check, or null if it wasn't run. */
  highSiteFindings: number | null;
  /** Local searches in Search Console, or null if it can't be read. */
  localQueries: number | null;
}): ReadinessItem[] {
  const { reviews, listings } = input;
  const items: ReadinessItem[] = [];

  items.push(
    input.highProfileFindings === null
      ? {
          id: "profile",
          label: "Complete Business Profile",
          status: "unknown",
          detail: "Link the profile to check it.",
        }
      : {
          id: "profile",
          label: "Complete Business Profile",
          status: input.highProfileFindings === 0 ? "ok" : "todo",
          detail:
            input.highProfileFindings === 0
              ? "No urgent fixes left on the profile."
              : `${input.highProfileFindings} urgent ${input.highProfileFindings === 1 ? "fix" : "fixes"} on the profile.`,
        },
  );

  if (!reviews) {
    items.push({
      id: "reviews",
      label: "Recent reviews, answered",
      status: "unknown",
      detail: "Reviews couldn't be read yet.",
    });
  } else {
    const fresh = reviews.last90 >= MIN_RECENT_REVIEWS;
    const answered =
      reviews.responseRate !== null && reviews.responseRate >= MIN_REPLY_RATE;
    items.push({
      id: "reviews",
      label: "Recent reviews, answered",
      status: fresh && answered ? "ok" : "todo",
      detail: `${reviews.last90} in the last 90 days${
        reviews.responseRate === null
          ? ""
          : `, ${Math.round(reviews.responseRate * 100)}% replied to`
      }.`,
    });
  }

  if (!listings) {
    items.push({
      id: "listings",
      label: "Same details in directories",
      status: "unknown",
      detail: "Directory listings haven't loaded.",
    });
  } else {
    const ok = listings.present >= MIN_LISTINGS && listings.mismatches === 0;
    items.push({
      id: "listings",
      label: "Same details in directories",
      status: ok ? "ok" : "todo",
      detail:
        listings.mismatches > 0
          ? `${listings.mismatches} details differ from the profile.`
          : `${listings.present} listings marked present${ok ? "" : `, aim for ${MIN_LISTINGS} or more`}.`,
    });
  }

  items.push(
    input.highSiteFindings === null
      ? {
          id: "site",
          label: "Website says what and where",
          status: "unknown",
          detail: "Run the website check in Setup.",
        }
      : {
          id: "site",
          label: "Website says what and where",
          status: input.highSiteFindings === 0 ? "ok" : "todo",
          detail:
            input.highSiteFindings === 0
              ? "No urgent problems on the homepage."
              : `${input.highSiteFindings} urgent ${input.highSiteFindings === 1 ? "problem" : "problems"} on the homepage.`,
        },
  );

  items.push(
    input.localQueries === null
      ? {
          id: "search",
          label: "Shows for local searches",
          status: "unknown",
          detail: "Search Console isn't connected.",
        }
      : {
          id: "search",
          label: "Shows for local searches",
          status: input.localQueries > 0 ? "ok" : "todo",
          detail:
            input.localQueries > 0
              ? `${input.localQueries} local searches bring the site up.`
              : "No local searches bring the site up yet.",
        },
  );
  return items;
}
