import { makeCheck, type PageScoreCheck, type PageScoreInput } from "./types";

// Checks for links, authorship and age: the trust signals on a page.

const DAY_MS = 86_400_000;

const noData = "Not read yet: this page isn't in the WordPress snapshot.";

export function internalLinksCheck(input: PageScoreInput): PageScoreCheck {
  const base = {
    id: "internal_links",
    label: "Links to related pages",
    group: "Links and trust",
    weight: 5,
    basis: "google",
  } as const;
  const { details } = input;
  if (!details) return makeCheck({ ...base, points: null, summary: noData });
  const links = details.internalLinks;
  const points = links >= 3 ? 1 : links >= 1 ? 0.5 : 0;
  return makeCheck({
    ...base,
    points,
    summary:
      links === 0
        ? "The page links to no other page on the site."
        : `${links} links to other pages on the site.`,
    actions:
      points === 1
        ? []
        : [
            {
              title: "Link to the pages a reader would want next",
              steps: [
                "Add 3 or more links in the body to related pages, using words that say what the page is.",
                "Also link to this page from related pages that rank or get visits.",
              ],
              basis: "google",
            },
          ],
  });
}

export function bylineCheck(input: PageScoreInput): PageScoreCheck {
  const base = {
    id: "byline",
    label: "Date and author on articles",
    group: "Links and trust",
    weight: 5,
    basis: "google",
  } as const;
  const { details } = input;
  // Only articles are expected to show who wrote them and when.
  if (!details || input.wpType !== "posts") {
    return makeCheck({
      ...base,
      points: null,
      summary: "Only checked on blog posts.",
    });
  }
  const dated = details.publishedAt !== null;
  const named = details.schemaTypes.includes("Person");
  return makeCheck({
    ...base,
    points: (Number(dated) + Number(named)) / 2,
    summary: `${dated ? "Has" : "No"} publish date, ${named ? "names" : "doesn't name"} an author.`,
    actions: [
      ...(dated
        ? []
        : [
            {
              title: "Show when the post was published",
              steps: ["Show the date on the page and in its markup."],
              basis: "google" as const,
            },
          ]),
      ...(named
        ? []
        : [
            {
              title: "Name who wrote it",
              steps: [
                "Add an author name and a short bio, and link to an author page. Google's guidance asks readers to be able to tell who made the content.",
              ],
              basis: "google" as const,
            },
          ]),
    ],
  });
}

export function freshnessCheck(input: PageScoreInput): PageScoreCheck {
  const base = {
    id: "fresh",
    label: "Recently updated",
    group: "Freshness",
    weight: 5,
    basis: "practice",
  } as const;
  if (!input.modifiedAt) {
    return makeCheck({ ...base, points: null, summary: noData });
  }
  const days = Math.max(
    0,
    Math.floor(
      (input.now.getTime() - new Date(input.modifiedAt).getTime()) / DAY_MS,
    ),
  );
  const points = days <= 180 ? 1 : days <= 365 ? 0.7 : days <= 730 ? 0.4 : 0.1;
  return makeCheck({
    ...base,
    points,
    summary: `Last edited ${days} days ago.`,
    actions:
      points >= 0.7
        ? []
        : [
            {
              title: "Check the facts and update what changed",
              steps: [
                "Update prices, dates, numbers and examples that are out of date.",
                "Only change the date if the content really changed; Google asks for honest dates.",
              ],
              basis: "practice",
            },
          ],
  });
}
