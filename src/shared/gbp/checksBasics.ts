// The scorecard checks on contact details and keywords. Weights are a judgment
// call, see checksProfile.ts.

import type { ScoreCheck, ScoreInput } from "./scoreTypes";

const GOOD_KEYWORDS = 5;

export function basicsCheck(input: ScoreInput): ScoreCheck {
  const { location: loc } = input;
  const parts = [
    { w: 0.35, ok: loc.hasHours, gap: "opening hours" },
    { w: 0.3, ok: Boolean(loc.website), gap: "website" },
    { w: 0.2, ok: Boolean(loc.phone), gap: "phone number" },
    { w: 0.15, ok: Boolean(loc.address), gap: "address" },
  ];
  const missing = parts.filter((p) => !p.ok).map((p) => p.gap);
  return {
    id: "basics",
    label: "Contact and hours",
    weight: 8,
    points: parts.reduce((s, p) => s + (p.ok ? p.w : 0), 0),
    summary: missing.length ? `Missing: ${missing.join(", ")}.` : "All set.",
    actions: missing.length
      ? [
          {
            title: `Add the ${missing.join(", ")}`,
            basis: "google",
            steps: [
              "Opening hours matter more than most people think: practitioners rate them above additional categories. Add holiday hours too.",
            ],
          },
        ]
      : [],
  };
}

export function keywordsCheck(input: ScoreInput): ScoreCheck {
  const base = {
    id: "keywords" as const,
    label: "Keywords tracked",
    weight: 4,
  };
  const { source, list } = input.keywords;
  if (source === "google")
    return {
      ...base,
      points: null,
      summary:
        list.length > 0
          ? `Not tracked here. Checked against Google's own search terms (${list.length}).`
          : "Not tracked here, and Google hasn't reported search terms for it yet.",
      actions: [],
    };
  if (list.length === 0)
    return {
      ...base,
      points: 0,
      summary: "No keywords are tracked for this business.",
      actions: [
        {
          title: "Add the keywords you want to rank for",
          basis: "practice",
          steps: [
            "Add the searches a customer would type, with the city. The grid tracks them and the scorecard checks the profile text against them.",
          ],
        },
      ],
    };
  return {
    ...base,
    points: Math.min(list.length / GOOD_KEYWORDS, 1),
    summary: `${list.length} tracked.`,
    actions:
      list.length < GOOD_KEYWORDS
        ? [
            {
              title: "Track a few more keywords",
              basis: "practice",
              steps: [
                `${list.length} tracked. Aim for about ${GOOD_KEYWORDS}: the main service, a second service and the "near me" version.`,
              ],
            },
          ]
        : [],
  };
}
