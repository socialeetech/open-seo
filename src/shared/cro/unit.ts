import { sort } from "remeda";
import { int, sumBy } from "./stats";
import { judgePages, type PageVerdict } from "./verdict";
import type { Cell, FunnelStep, SiteType } from "./types";

// A small store makes ten sales a month: far too few to compare pages by. The
// step before the sale happens more often and still shows intent, and staying
// on the page more often again. Pages and sources are judged by the furthest
// one that happened often enough.

/** Fewer than this and a comparison between pages is luck. */
const ENOUGH = 30;

export type Unit = {
  kind: "goal" | "micro" | "engaged";
  /** "1 cart" / "20 carts". */
  one: string;
  many: string;
  /** Sales or leads that follow from one of these, to put a cost on a gap. */
  worth: number;
  /** Whether sales or leads were too few to judge by. */
  tooFew: boolean;
};

export function pickUnit(siteType: SiteType, steps: FunnelStep[]): Unit {
  const goals = steps.at(-1)?.total ?? 0;
  const store = siteType === "ecommerce";
  if (goals >= ENOUGH)
    return {
      kind: "goal",
      one: store ? "order" : "lead",
      many: store ? "orders" : "leads",
      worth: 1,
      tooFew: false,
    };
  const micro =
    steps.find((s) => s.event === (store ? "add_to_cart" : "form_start"))
      ?.total ?? 0;
  if (micro >= ENOUGH)
    return {
      kind: "micro",
      one: store ? "cart" : "form started",
      many: store ? "carts" : "forms started",
      worth: goals / micro,
      tooFew: true,
    };
  return {
    kind: "engaged",
    one: "visit that stayed",
    many: "visits that stayed",
    worth: 0,
    tooFew: true,
  };
}

export const inUnits = (n: number, unit: Pick<Unit, "one" | "many">) =>
  `${int(n)} ${Math.round(n) === 1 ? unit.one : unit.many}`;

export const STAYED = { one: "visit that stayed", many: "visits that stayed" };

/** A page's verdict, and what it was judged by. */
export type JudgedPage = PageVerdict & { by: "unit" | "stayed" };

/**
 * Judges pages by the unit, and by whether people stay where that happened too
 * rarely to tell. `lost` comes back in sales or leads.
 */
export function judge(cells: Cell[], unit: Unit, goals: number): JudgedPage[] {
  const stayed = sumBy(cells, (c) => c.engaged);
  const worthStaying = stayed > 0 ? goals / stayed : 0;
  const byStaying = new Map(
    judgePages(cells.map((c) => ({ ...c, conversions: c.engaged }))).map(
      (p) => [p.page, p],
    ),
  );
  const judged = judgePages(inUnit(cells, unit)).map((p): JudgedPage => {
    const second = byStaying.get(p.page);
    const useSecond =
      unit.kind === "engaged" || (p.verdict === "too_little_data" && second);
    const v = useSecond && second ? second : p;
    const worth = useSecond ? worthStaying : unit.worth;
    return {
      ...v,
      by: useSecond ? "stayed" : "unit",
      lost: v.lost === null ? null : v.lost * worth,
    };
  });
  return sort(
    judged,
    (a, b) => (b.lost ?? 0) - (a.lost ?? 0) || b.sessions - a.sessions,
  );
}

/** Cells with the unit's count where the rules look for conversions. */
export const inUnit = (cells: Cell[], unit: Unit): Cell[] =>
  cells.map((c) => ({
    ...c,
    conversions:
      unit.kind === "goal"
        ? c.conversions
        : unit.kind === "micro"
          ? c.micro
          : c.engaged,
  }));

/** Cells added up under another name, such as the kind of page. */
export function regroup(cells: Cell[], nameOf: (cell: Cell) => string): Cell[] {
  const groups = new Map<string, Cell[]>();
  for (const c of cells) {
    const key = `${nameOf(c)}\n${c.source}`;
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  return [...groups.values()].flatMap((rows) => {
    const [first] = rows;
    return first
      ? [
          {
            page: nameOf(first),
            source: first.source,
            sessions: sumBy(rows, (r) => r.sessions),
            conversions: sumBy(rows, (r) => r.conversions),
            engaged: sumBy(rows, (r) => r.engaged),
            micro: sumBy(rows, (r) => r.micro),
          },
        ]
      : [];
  });
}

const KINDS: Array<[RegExp, string]> = [
  [/^\/$/, "Home page"],
  [/\/(products?|item)\//i, "Product pages"],
  [
    /\/(collections?|category|product-category|shop)(\/|$)/i,
    "Collection pages",
  ],
  [/\/(blogs?|news|insights|articles?|glossary)(\/|$)/i, "Blog and guides"],
  [/\/(cart|checkouts?|account|login|orders?)(\/|$)/i, "Cart and account"],
];
export const pageKind = (path: string) =>
  KINDS.find(([pattern]) => pattern.test(path))?.[1] ?? "Other pages";
