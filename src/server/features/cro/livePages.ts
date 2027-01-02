import { sort } from "remeda";
import { readPage } from "@/server/features/cro/readPage";
import { pageKind } from "@/shared/cro/unit";
import type { Cell } from "@/shared/cro/types";

// The project's own pages, as they are right now.

/** Some sites only answer on "www". */
export async function readOwnPage(domain: string, path: string) {
  const first = await readPage(`https://${domain}${path}`);
  if (first.ok) return first;
  const second = await readPage(`https://www.${domain}${path}`);
  return second.ok ? second : first;
}

const BUSIEST = 3;

/** The pages to read first: where most visitors who could buy land. */
export function busiestPages(cells: Cell[]): string[] {
  const pages = new Map<string, number>();
  for (const c of cells)
    pages.set(c.page, (pages.get(c.page) ?? 0) + c.sessions);
  return sort(
    [...pages].filter(
      ([page]) =>
        !["Cart and account", "Blog and guides"].includes(pageKind(page)),
    ),
    (a, b) => b[1] - a[1],
  )
    .slice(0, BUSIEST)
    .map(([page]) => page);
}
