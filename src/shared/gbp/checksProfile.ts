// The scorecard checks that read the profile's own text: category, name,
// description, services, basics and keywords. Each returns one ScoreCheck.
// Weights follow what local SEO practitioners rate highest (Whitespark's
// Local Search Ranking Factors): the primary category first, then reviews,
// then the completeness of the profile. Nobody outside Google knows the real
// weights, so these are a judgment call and the page says so.

import { GBP_DESCRIPTION_MAX_CHARS } from "../gbp";
import type { ScoreCheck, ScoreInput } from "./scoreTypes";
import { cityOf, keywordCore, words } from "./text";

const GOOD_DESCRIPTION = 400;
const MIN_SERVICE_TEXT = 60;
const GOOD_SERVICES = 5;
const LONG_NAME = 60;
const STUFFED_REPEATS = 3;

function share(have: number, of: number): number {
  return of === 0 ? 1 : have / of;
}

function weighted(parts: Array<{ w: number; v: number | null }>): number {
  const live = parts.filter((p) => p.v !== null);
  const total = live.reduce((s, p) => s + p.w, 0);
  if (total === 0) return 0;
  return live.reduce((s, p) => s + p.w * (p.v ?? 0), 0) / total;
}

/** The share of tracked keywords whose core words appear in the text. */
function keywordCoverage(
  input: ScoreInput,
  text: string,
): { covered: number | null; missing: string[] } {
  const keywords = input.keywords.list;
  if (keywords.length === 0) return { covered: null, missing: [] };
  const have = new Set(words(text));
  const missing = keywords.filter((k) => {
    const core = keywordCore(k, input.location.address);
    return core.some((w) => !have.has(w));
  });
  return {
    covered: share(keywords.length - missing.length, keywords.length),
    missing,
  };
}

export function categoryCheck(input: ScoreInput): ScoreCheck {
  const { location: loc } = input;
  const base = { id: "category" as const, label: "Categories", weight: 14 };
  if (!loc.primaryCategory)
    return {
      ...base,
      points: 0,
      summary: "No primary category is set.",
      actions: [
        {
          title: "Set a primary category",
          basis: "google",
          steps: [
            "Pick the category that describes your core business. Practitioners rank it as the single strongest local ranking signal.",
          ],
        },
      ],
    };
  const own = new Set([
    loc.primaryCategory.id,
    ...loc.additionalCategories.map((c) => c.id),
  ]);
  const categoryWords = new Set(
    words(
      [loc.primaryCategory, ...loc.additionalCategories]
        .map((c) => c.name)
        .join(" "),
    ),
  );
  const unmatched = input.keywords.list.filter((k) => {
    const core = keywordCore(k, loc.address);
    if (core.length === 0) return false;
    if (core.some((w) => categoryWords.has(w))) return false;
    // Google's own category search may still link the term to this profile.
    return !input.categoryCandidates.some(
      (c) =>
        c.term === k.toLowerCase() && c.categories.some((x) => own.has(x.id)),
    );
  });
  const suggestions = input.categoryCandidates
    .flatMap((c) => c.categories)
    .filter((c) => !own.has(c.id));
  const unique = [...new Map(suggestions.map((c) => [c.id, c])).values()];
  const noExtra = loc.additionalCategories.length === 0;
  const mismatch =
    input.keywords.list.length === 0
      ? 0
      : unmatched.length / input.keywords.list.length;
  const points = Math.max(0, 1 - 0.7 * mismatch - (noExtra ? 0.15 : 0));
  const actions: ScoreCheck["actions"] = [];
  if (unmatched.length > 0)
    actions.push({
      title: "Category doesn't match what you want to rank for",
      basis: "practice",
      steps: [
        `Nothing in the categories (${loc.primaryCategory.name}${loc.additionalCategories.length ? `, ${loc.additionalCategories.map((c) => c.name).join(", ")}` : ""}) lines up with: ${unmatched.slice(0, 4).join("; ")}.`,
        unique.length
          ? `Google's category search suggests: ${unique
              .slice(0, 3)
              .map((c) => c.name)
              .join(
                ", ",
              )}. Switch the primary only if it describes the core business.`
          : "Check the primary category is the one that fits these searches best.",
      ],
    });
  if (noExtra)
    actions.push({
      title: "Add secondary categories",
      basis: "practice",
      steps: [
        "Add the other things you really are, such as a second service line. Keep the primary for the main business.",
      ],
    });
  return {
    ...base,
    points,
    summary:
      `Primary: ${loc.primaryCategory.name}. ${loc.additionalCategories.length} more.` +
      (unmatched.length
        ? ` ${unmatched.length} of ${input.keywords.list.length} keywords don't match.`
        : ""),
    actions,
  };
}

export function titleCheck(input: ScoreInput): ScoreCheck {
  const { location: loc } = input;
  const title = loc.title;
  const city = cityOf(loc.address)?.toLowerCase();
  const lower = title.toLowerCase();
  const problems: string[] = [];
  if (city && lower.includes(city)) problems.push(`the city "${city}"`);
  const phrase = input.keywords.list.find((k) => {
    const core = keywordCore(k, loc.address);
    return core.length >= 2 && core.every((w) => lower.includes(w));
  });
  if (phrase) problems.push(`the keyword "${phrase}"`);
  const separators = /[|:•]| - | – /.test(title);
  const shouting =
    title.length > 8 && title === title.toUpperCase() && /[A-Z]/.test(title);
  let points = 1;
  if (problems.length) points -= 0.5;
  if (separators) points -= 0.25;
  if (shouting) points -= 0.15;
  if (title.length > LONG_NAME) points -= 0.1;
  const actions: ScoreCheck["actions"] = [];
  if (problems.length || separators)
    actions.push({
      title: "Check the business name is your real name",
      basis: "google",
      steps: [
        `The name contains ${problems.join(" and ") || "a separator or tagline"}. Google wants the name people see on your signboard, nothing added. Keywords in the name do help ranking, which is why it's tempting, but stuffing is a common reason profiles get suspended.`,
        "If it really is your registered name, leave it. If not, edit it back.",
      ],
    });
  if (shouting)
    actions.push({
      title: "Name is in all capitals",
      basis: "google",
      steps: ["Use normal capitalisation unless the brand is an acronym."],
    });
  if (title.length > LONG_NAME && actions.length === 0)
    actions.push({
      title: "Name is long",
      basis: "practice",
      steps: [
        `${title.length} characters. Long names get cut off in results; check nothing extra crept in.`,
      ],
    });
  return {
    id: "title",
    label: "Business name",
    weight: 6,
    points: Math.max(0, points),
    summary: actions.length
      ? `"${title}" needs a look.`
      : `"${title}" looks clean.`,
    actions,
  };
}

function stuffedPhrase(desc: string, keywords: string[]): string | null {
  const lower = desc.toLowerCase();
  return (
    keywords.find((k) => {
      const phrase = k.toLowerCase();
      return lower.split(phrase).length - 1 >= STUFFED_REPEATS;
    }) ?? null
  );
}

export function descriptionCheck(input: ScoreInput): ScoreCheck {
  const { location: loc } = input;
  const base = { id: "description" as const, label: "Description", weight: 8 };
  const desc = loc.description ?? "";
  if (!desc)
    return {
      ...base,
      points: 0,
      summary: "There is no description.",
      actions: [
        {
          title: "Write the business description",
          basis: "google",
          steps: [
            `Up to ${GBP_DESCRIPTION_MAX_CHARS} characters. Say what you do, for whom and where, in plain sentences. Work in the words people search for where they're true, and the city once.`,
          ],
        },
      ],
    };
  const { covered, missing } = keywordCoverage(
    input,
    `${desc} ${loc.primaryCategory?.name ?? ""}`,
  );
  const city = cityOf(loc.address);
  const hasCity = city ? desc.toLowerCase().includes(city.toLowerCase()) : null;
  const link = /https?:\/\/|www\./i.test(desc);
  const stuffed = stuffedPhrase(desc, input.keywords.list);
  let points = weighted([
    { w: 0.3, v: Math.min(desc.length / GOOD_DESCRIPTION, 1) },
    { w: 0.5, v: covered },
    { w: 0.2, v: hasCity === null ? null : hasCity ? 1 : 0 },
  ]);
  if (link) points -= 0.2;
  if (stuffed) points -= 0.3;
  const actions: ScoreCheck["actions"] = [];
  if (missing.length)
    actions.push({
      title: "Description doesn't use your keywords",
      basis: "practice",
      steps: [
        `Work these in where they're true: ${missing.slice(0, 5).join("; ")}.`,
        "Write it for a person first. Repeating the same phrase is treated as stuffing.",
      ],
    });
  if (desc.length < GOOD_DESCRIPTION)
    actions.push({
      title: "Description is short",
      basis: "practice",
      steps: [
        `${desc.length} of ${GBP_DESCRIPTION_MAX_CHARS} characters. Add what you offer, how long you've done it and which areas you serve. Only the first line shows before a tap, so lead with the main thing.`,
      ],
    });
  if (hasCity === false)
    actions.push({
      title: "Mention the city",
      basis: "practice",
      steps: [`"${city}" is in the address but not the description.`],
    });
  if (link)
    actions.push({
      title: "Remove the link from the description",
      basis: "google",
      steps: ["Links aren't allowed there. The website field is the place."],
    });
  if (stuffed)
    actions.push({
      title: "Keyword repeated too often",
      basis: "google",
      steps: [
        `"${stuffed}" appears ${STUFFED_REPEATS}+ times. Say it once and write the rest naturally. Stuffing the description is a recognised suspension risk.`,
      ],
    });
  return {
    ...base,
    points: Math.max(0, Math.min(1, points)),
    summary: `${desc.length} characters.${covered === null ? "" : ` Covers ${Math.round(covered * 100)}% of the keywords.`}`,
    actions,
  };
}

export function servicesCheck(input: ScoreInput): ScoreCheck {
  const { services } = input.location;
  const base = { id: "services" as const, label: "Services", weight: 10 };
  if (services.length === 0)
    return {
      ...base,
      points: 0,
      summary: "No services are listed.",
      actions: [
        {
          title: "Add each service with a title and a description",
          basis: "practice",
          steps: [
            "Add one entry per service you sell. Use the words customers search for in the title and a plain sentence or two in the description.",
            "If you can't add any, the primary category may not support services. That's worth checking too.",
          ],
        },
      ],
    };
  const noText = services.filter(
    (s) => (s.description ?? "").trim().length < MIN_SERVICE_TEXT,
  );
  const { covered, missing } = keywordCoverage(
    input,
    services.map((s) => `${s.name} ${s.description ?? ""}`).join(" "),
  );
  const points = weighted([
    { w: 0.3, v: Math.min(services.length / GOOD_SERVICES, 1) },
    { w: 0.4, v: share(services.length - noText.length, services.length) },
    { w: 0.3, v: covered },
  ]);
  const actions: ScoreCheck["actions"] = [];
  if (noText.length)
    actions.push({
      title: `Describe ${noText.length} service${noText.length === 1 ? "" : "s"}`,
      basis: "practice",
      steps: [
        `No useful description on: ${noText
          .slice(0, 6)
          .map((s) => s.name)
          .join(
            ", ",
          )}. Write a sentence or two on what's included and who it's for.`,
      ],
    });
  if (missing.length)
    actions.push({
      title: "Services don't use your keywords",
      basis: "practice",
      steps: [
        `Add or reword services so these show up in their titles or descriptions: ${missing.slice(0, 5).join("; ")}.`,
      ],
    });
  if (services.length < GOOD_SERVICES)
    actions.push({
      title: "List more of your services",
      basis: "practice",
      steps: [`${services.length} listed. Add every service you really offer.`],
    });
  return {
    ...base,
    points,
    summary: `${services.length} listed, ${services.length - noText.length} with a description.`,
    actions,
  };
}
