import { sort } from "remeda";
import type { StoredTask } from "./types";

export type Effort = "quick" | "half-day" | "big";

export const EFFORT_LABEL: Record<Effort, string> = {
  quick: "About 15 min",
  "half-day": "Half a day",
  big: "A few days",
};

const EFFORT_DIVISOR: Record<Effort, number> = {
  quick: 1,
  "half-day": 1.6,
  big: 2.6,
};

const BIG = new Set([
  "new_page",
  "new_section",
  "support_page",
  "case_study",
  "topic_depth",
  "merge_pages",
  "author_byline",
  "about_page",
  "conversion_leak",
  "page_revamp",
  "page_speed_fix",
]);

const QUICK = new Set([
  "image_alt",
  "title_too_long",
  "title_too_short",
  "duplicate_title",
  "duplicate_meta",
  "no_meta_description",
  "meta_too_long",
  "meta_too_short",
  "query_in_title",
  "indexnow",
  "schema_home",
  "page_schema",
  "faq_add",
  "case_link",
  "conversion_tracking",
  "gbp_landing",
]);

/** A rough size for the job, by what kind of change it is. */
export function effortOf(type: string): Effort {
  if (QUICK.has(type)) return "quick";
  return BIG.has(type) ? "big" : "half-day";
}

const MAX_PER_CATEGORY = 3;

/**
 * The few jobs to do this week: highest payoff for the effort, spread across
 * categories so one kind of work doesn't fill the list.
 */
export function startHere(tasks: StoredTask[], size = 7): StoredTask[] {
  const live = tasks.filter((t) => t.status === "open" || t.status === "doing");
  const ranked = sort(
    live,
    (a, b) =>
      b.priority / EFFORT_DIVISOR[effortOf(b.type)] -
      a.priority / EFFORT_DIVISOR[effortOf(a.type)],
  );
  const used = new Map<string, number>();
  const out: StoredTask[] = [];
  for (const task of ranked) {
    const n = used.get(task.category) ?? 0;
    if (n >= MAX_PER_CATEGORY) continue;
    used.set(task.category, n + 1);
    out.push(task);
    if (out.length >= size) break;
  }
  return out;
}
