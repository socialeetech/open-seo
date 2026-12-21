import { pageKey } from "../page-key";
import {
  clamp01,
  makeCheck,
  type PageScoreCheck,
  type PageScoreInput,
} from "./types";

// Checks that read the page itself: can it be found, is it built well, and is
// it linked and current. They come from the WordPress snapshot, so a page we
// only know from Search Console leaves most of them unread (points = null).

// Display limits, not ranking rules: Google cuts by pixel width, and these are
// where titles and descriptions usually start to be shortened.
const TITLE_LONG = 60;
const DESCRIPTION_LONG = 160;
const THIN_WORDS = 150;
const SHORT_WORDS = 300;

const noData = "Not read yet: this page isn't in the WordPress snapshot.";

export function indexableCheck(input: PageScoreInput): PageScoreCheck {
  const base = {
    id: "indexable",
    label: "Can be indexed",
    group: "Can be found",
    weight: 12,
    basis: "google",
  } as const;
  const { details } = input;
  if (!details) {
    return makeCheck({ ...base, points: null, summary: noData });
  }
  const blocked = details.robots?.includes("noindex") === true;
  return makeCheck({
    ...base,
    points: blocked ? 0 : 1,
    summary: blocked
      ? "The page is set to noindex, so Google is told to leave it out."
      : "Nothing on the page keeps it out of Google.",
    actions: blocked
      ? [
          {
            title: "Remove noindex if this page should rank",
            steps: [
              "Open the page's SEO settings (Yoast or the theme) and set it to allow search engines.",
              "Check it isn't blocked in robots.txt, then ask Google to recrawl it in Search Console.",
            ],
            basis: "google",
          },
        ]
      : [],
  });
}

export function canonicalCheck(input: PageScoreInput): PageScoreCheck {
  const base = {
    id: "canonical",
    label: "Canonical points to itself",
    group: "Can be found",
    weight: 5,
    basis: "google",
  } as const;
  const { details } = input;
  if (!details) return makeCheck({ ...base, points: null, summary: noData });
  if (!details.canonical) {
    return makeCheck({
      ...base,
      points: 0.5,
      summary: "No canonical address is set.",
      actions: [
        {
          title: "Set a canonical address",
          steps: [
            "Add a canonical link to this page's own address, so duplicates of it don't compete.",
          ],
          basis: "google",
        },
      ],
    });
  }
  const own = pageKey(input.url);
  const elsewhere = own !== null && pageKey(details.canonical) !== own;
  return makeCheck({
    ...base,
    points: elsewhere ? 0 : 1,
    summary: elsewhere
      ? `The canonical points to another address (${details.canonical}), so this page may be skipped in results.`
      : "The canonical is this page's own address.",
    actions: elsewhere
      ? [
          {
            title: "Check why the canonical points elsewhere",
            steps: [
              "If this page should rank on its own, change its canonical to its own address.",
              "If it really is a duplicate, point internal links at the canonical page instead.",
            ],
            basis: "google",
          },
        ]
      : [],
  });
}

export function titleCheck(input: PageScoreInput): PageScoreCheck {
  const base = {
    id: "title",
    label: "Search title",
    group: "On the page",
    weight: 6,
    basis: "practice",
  } as const;
  const text = (input.metaTitle ?? input.title ?? "").trim();
  if (input.wpType === null) {
    return makeCheck({ ...base, points: null, summary: noData });
  }
  if (text === "") {
    return makeCheck({
      ...base,
      points: 0,
      summary: "The page has no title.",
      actions: [
        {
          title: "Write a title that says what the page is",
          steps: [
            "Lead with the topic or service in plain words, the way a searcher would say it.",
          ],
          basis: "practice",
        },
      ],
    });
  }
  const long = text.length > TITLE_LONG;
  return makeCheck({
    ...base,
    points: long ? 0.7 : 1,
    summary: long
      ? `The title is ${text.length} characters, so Google may cut it short.`
      : `The title is ${text.length} characters.`,
    actions: long
      ? [
          {
            title: "Shorten the title so the main words survive",
            steps: [
              `Keep the words that matter in the first ${TITLE_LONG} characters.`,
            ],
            basis: "practice",
          },
        ]
      : [],
  });
}

export function descriptionCheck(input: PageScoreInput): PageScoreCheck {
  const base = {
    id: "description",
    label: "Search description",
    group: "On the page",
    weight: 6,
    basis: "practice",
  } as const;
  if (input.wpType === null) {
    return makeCheck({ ...base, points: null, summary: noData });
  }
  const text = (input.metaDescription ?? "").trim();
  if (text === "") {
    return makeCheck({
      ...base,
      points: 0,
      summary: "No meta description, so Google picks its own snippet.",
      actions: [
        {
          title: "Write a description as the snippet you want shown",
          steps: [
            "Say what the page offers and why to click, in about two sentences.",
            "Google may still use page text instead, but a good one often gets used.",
          ],
          basis: "practice",
        },
      ],
    });
  }
  const long = text.length > DESCRIPTION_LONG;
  return makeCheck({
    ...base,
    points: long ? 0.7 : 1,
    summary: long
      ? `The description is ${text.length} characters and may be cut.`
      : `The description is ${text.length} characters.`,
    actions: long
      ? [
          {
            title: "Tighten the description",
            steps: [
              `Put the point in the first ${DESCRIPTION_LONG} characters.`,
            ],
            basis: "practice",
          },
        ]
      : [],
  });
}

export function h1Check(input: PageScoreInput): PageScoreCheck {
  const base = {
    id: "h1",
    label: "One main heading",
    group: "On the page",
    weight: 5,
    basis: "practice",
  } as const;
  const { details } = input;
  if (!details) return makeCheck({ ...base, points: null, summary: noData });
  const count = details.headings.filter((h) => h.level === 1).length;
  // Most WordPress themes print the H1 from the title, outside the body we read.
  if (count === 0) {
    return makeCheck({
      ...base,
      points: null,
      summary:
        "No H1 in the body text; the theme usually adds it from the title.",
    });
  }
  return makeCheck({
    ...base,
    points: count === 1 ? 1 : 0.4,
    summary:
      count === 1
        ? "One H1 in the body."
        : `${count} H1 headings in the body, so the main topic is unclear.`,
    actions:
      count === 1
        ? []
        : [
            {
              title: "Keep one H1 and make the others H2",
              steps: [
                "Make the H1 match the title's topic, and turn the other H1s into H2s.",
              ],
              basis: "practice",
            },
          ],
  });
}

export function structureCheck(input: PageScoreInput): PageScoreCheck {
  const base = {
    id: "structure",
    label: "Sections with headings",
    group: "On the page",
    weight: 4,
    basis: "practice",
  } as const;
  const { details } = input;
  const words = input.wordCount ?? 0;
  if (!details || words < 400) {
    return makeCheck({
      ...base,
      points: null,
      summary: details ? "A short page doesn't need sections." : noData,
    });
  }
  const h2 = details.headings.filter((h) => h.level === 2).length;
  const points = h2 >= 2 ? 1 : h2 === 1 ? 0.5 : 0;
  return makeCheck({
    ...base,
    points,
    summary: `${words} words under ${h2} H2 ${h2 === 1 ? "heading" : "headings"}.`,
    actions:
      points === 1
        ? []
        : [
            {
              title: "Break the page into sections with clear headings",
              steps: [
                "Give each question or sub-topic its own H2, and answer it in the first sentence under it.",
              ],
              basis: "practice",
            },
          ],
  });
}

export function depthCheck(input: PageScoreInput): PageScoreCheck {
  const base = {
    id: "depth",
    label: "Enough to read",
    group: "On the page",
    weight: 5,
    basis: "google",
  } as const;
  const words = input.wordCount;
  if (words === null) {
    return makeCheck({ ...base, points: null, summary: noData });
  }
  const points = words < THIN_WORDS ? 0 : words < SHORT_WORDS ? 0.5 : 1;
  return makeCheck({
    ...base,
    points,
    summary: `${words} words. There is no ideal length; this only catches pages with almost nothing on them.`,
    actions:
      points === 1
        ? []
        : [
            {
              title: "Add what a visitor came for",
              steps: [
                "Answer the question the page's search terms imply, with examples, numbers or steps.",
                "If it's a tool page, add a short explanation, an example and a few questions around it.",
              ],
              basis: "google",
            },
          ],
  });
}

export function imageAltCheck(input: PageScoreInput): PageScoreCheck {
  const base = {
    id: "image_alt",
    label: "Images have alt text",
    group: "On the page",
    weight: 4,
    basis: "google",
  } as const;
  const { details } = input;
  if (!details) return makeCheck({ ...base, points: null, summary: noData });
  if (details.imageCount === 0) {
    return makeCheck({
      ...base,
      points: null,
      summary: "No images in the body.",
    });
  }
  const missing = details.imagesMissingAlt;
  return makeCheck({
    ...base,
    points: clamp01(1 - missing / details.imageCount),
    summary:
      missing === 0
        ? `All ${details.imageCount} images have alt text.`
        : `${missing} of ${details.imageCount} images have no alt text.`,
    actions:
      missing === 0
        ? []
        : [
            {
              title: "Describe each image in its alt text",
              steps: [
                "Say what the picture shows in a short phrase. Skip alt text on purely decorative images.",
              ],
              basis: "google",
            },
          ],
  });
}
