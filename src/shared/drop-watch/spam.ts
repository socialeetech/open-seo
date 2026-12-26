import { sort } from "remeda";
import type { TaskDraft } from "@/shared/seo-tasks/types";

// A site showing for gambling or pill searches it has nothing to do with has
// usually been hacked: the text is put there for Google and hidden from people,
// so Search Console is often the first place it shows.

/**
 * Words hacked sites get filled with. Works as RE2, so Google does the
 * filtering. Kept to words an honest site almost never shows for: plain "slot",
 * "casino", "toto" (a tile brand) and "judi" (a common Hindi word) aren't here.
 */
export const SPAM_PATTERN =
  "(^|[^a-z])([a-z]{3,}toto|[a-z]*togel|gacor|maxwin|sbobet|judi online|judi bola|slot online|situs slot|viagra|cialis)([^a-z]|$)";
const MIN_QUERIES = 2;
const MIN_IMPRESSIONS = 100;
const SHOWN = 5;

type SpamRow = { query: string; page: string; impressions: number };

function busiest(rows: SpamRow[], keyOf: (row: SpamRow) => string) {
  const totals = new Map<string, number>();
  for (const row of rows)
    totals.set(keyOf(row), (totals.get(keyOf(row)) ?? 0) + row.impressions);
  return sort([...totals], (a, b) => b[1] - a[1]);
}

const line = ([name, n]: [string, number]) =>
  `${name}: ${n.toLocaleString("en-US")} views`;

/** The job when the site shows for spam searches, or null when it's clean. */
export function spamTask(key: string, rows: SpamRow[]): TaskDraft | null {
  const queries = busiest(rows, (r) => r.query);
  const pages = busiest(rows, (r) => r.page);
  const views = rows.reduce((sum, r) => sum + r.impressions, 0);
  const [worst] = pages;
  if (!worst || queries.length < MIN_QUERIES || views < MIN_IMPRESSIONS)
    return null;
  return {
    key,
    category: "technical",
    type: "search_spam",
    source: "watch",
    title:
      "Check the site for a hack: Google shows it for gambling or pill searches",
    detail: `${pages.length === 1 ? "One page" : `${pages.length} pages`} showed ${views.toLocaleString("en-US")} times in 28 days for searches like "${queries[0]?.[0]}". That usually means hidden text or links were added to the site. If the site really covers this, dismiss the task and it won't come back.`,
    steps: [
      "Take a full backup before changing anything.",
      "In Search Console, open Security & Manual Actions and note any warning.",
      "Inspect the first page below in Search Console, choose View crawled page and search the HTML for these words. Hidden text is often shown only to Google.",
      "Run a malware scan, or ask the host to. Look for admin users, plugins and changed files nobody recognises.",
      "Remove what you find, update everything, and change the admin, hosting and database passwords.",
      "Request indexing for the cleaned pages. Google can take a few weeks to forget the old text.",
    ],
    evidence: [
      ...queries.slice(0, SHOWN).map(([q, n]) => line([`"${q}"`, n])),
      ...pages.slice(0, SHOWN).map(line),
    ],
    expect: "The site stops showing for these searches.",
    url: worst[0],
    query: null,
    priority: 100,
    estClicks: null,
  };
}
