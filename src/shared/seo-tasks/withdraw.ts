import type { TaskContext } from "./context";
import { existingPageFor, fitsBusiness, judge, worthWriting } from "./quality";
import type { StoredTask, TaskSource } from "./types";

const PAGE_IDEAS = new Set(["new_page", "new_section"]);

/**
 * Page ideas saved earlier that shouldn't be on the list any more: today's
 * rules say the search isn't one for this business, or it has dropped out of
 * the data with no page written for it. Judged on the site alone, so an old
 * idea can't sit there for as long as Search Console is disconnected.
 */
export function withdrawnIdeas(
  ctx: TaskContext,
  saved: StoredTask[],
  detectedKeys: ReadonlySet<string>,
  complete: ReadonlySet<TaskSource>,
): string[] {
  // Half a site is half a vocabulary, and would throw out good ideas.
  if (!ctx.site || ctx.site.capped) return [];
  const ideas = saved.flatMap((t) =>
    t.status === "open" &&
    // Someone has picked it up, so it's theirs to drop.
    !t.assignee &&
    !t.approval &&
    PAGE_IDEAS.has(t.type) &&
    t.query &&
    !detectedKeys.has(t.key)
      ? [{ key: t.key, source: t.source, query: t.query }]
      : [],
  );
  const verdicts = judge(
    ctx,
    ideas.map((i) => ({ query: i.query, size: 0 })),
  );
  return ideas.flatMap((idea) => {
    const verdict = verdicts.get(idea.query.toLowerCase());
    if (verdict?.coveredBy || existingPageFor(ctx, idea.query)) return [];
    const fits = worthWriting(verdict) && fitsBusiness(ctx, idea.query);
    return !fits || complete.has(idea.source) ? [idea.key] : [];
  });
}
