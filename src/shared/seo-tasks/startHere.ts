import { sort } from "remeda";
import { pageKey } from "@/shared/page-key";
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
  "search_drop",
]);

/** A rough size for the job, by what kind of change it is. */
export function effortOf(type: string): Effort {
  if (QUICK.has(type)) return "quick";
  return BIG.has(type) ? "big" : "half-day";
}

/** Someone has started it, said yes to it or put a date on it, or it can't wait. */
const committed = (t: StoredTask) =>
  t.type === "search_spam" ||
  t.status === "doing" ||
  t.approval === "approved" ||
  t.dueDate !== null;

const MAX_PER_CATEGORY = 3;
const FOCUS_SIZE = 10;
const KEY_PAGE_LIFT = 1.25;

/**
 * The few jobs to do now: work already under way first, then the highest
 * payoff for the effort, spread across categories so one kind of work doesn't
 * fill the list. Pages the project named as its key pages count for more,
 * since that is where a visit turns into an enquiry or a sale.
 */
export function startHere(
  tasks: StoredTask[],
  keyPages: readonly string[] = [],
  size = FOCUS_SIZE,
): StoredTask[] {
  const key = new Set(keyPages.map((url) => pageKey(url)));
  const payoff = (t: StoredTask) =>
    (t.priority * (t.url && key.has(pageKey(t.url)) ? KEY_PAGE_LIFT : 1)) /
    EFFORT_DIVISOR[effortOf(t.type)];
  const ranked = sort(
    tasks.filter(
      (t) =>
        (t.status === "open" || t.status === "doing") &&
        // A question to answer, not a job to do.
        t.type !== "paid_lookup",
    ),
    (a, b) =>
      Number(committed(b)) - Number(committed(a)) || payoff(b) - payoff(a),
  );
  const used = new Map<string, number>();
  const out: StoredTask[] = [];
  for (const task of ranked) {
    if (out.length >= size) break;
    const n = used.get(task.category) ?? 0;
    if (!committed(task) && n >= MAX_PER_CATEGORY) continue;
    used.set(task.category, n + 1);
    out.push(task);
  }
  return out;
}
