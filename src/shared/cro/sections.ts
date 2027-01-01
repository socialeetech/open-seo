import { sort } from "remeda";

// Reads what the tracking script (trackingScript.ts) sends to Analytics: which
// sections people reached, where they stopped, what they pressed, and the form
// field they gave up on.

export const CRO_EVENTS = {
  section: "cro_section",
  time: "cro_time",
  leave: "cro_leave",
  click: "cro_click",
  field: "cro_field",
} as const;
/** The one Analytics custom dimension the script needs. */
export const CRO_PARAM = "cro_item";

export type ItemRow = {
  event: string;
  item: string;
  sessions: number;
  /** Seconds, for cro_time. */
  value: number;
};

export type SectionRow = {
  name: string;
  /** Share of the page's visits that got this far. */
  reach: number;
  /** Share of the page's visits that ended here. */
  left: number;
  seconds: number | null;
};

export type SectionReport = {
  sections: SectionRow[];
  clicks: Array<{ name: string; share: number }>;
  fields: Array<{ name: string; sessions: number }>;
  /** Where interest dies: the widest fall from one section to the next. */
  biggestFall: {
    from: string;
    to: string;
    before: number;
    after: number;
  } | null;
};

const MIN_VISITS = 50;
const MIN_FALL = 0.2;

/** "03 Reviews": the number keeps sections in the page's own order. */
const nameOf = (item: string) => item.replace(/^\d{2} /, "");

/** Null until enough visits were tracked to say anything. */
export function readSections(rows: ItemRow[]): SectionReport | null {
  const of = (event: string) => rows.filter((r) => r.event === event);
  const seen = sort(of(CRO_EVENTS.section), (a, b) =>
    a.item.localeCompare(b.item),
  );
  // Every tracked visit sees the first section or later, so the busiest one
  // stands for all of them.
  const visits = Math.max(0, ...seen.map((r) => r.sessions));
  if (visits < MIN_VISITS) return null;
  const left = new Map(of(CRO_EVENTS.leave).map((r) => [r.item, r.sessions]));
  const time = new Map(of(CRO_EVENTS.time).map((r) => [r.item, r]));
  const sections = seen.map((r): SectionRow => {
    const t = time.get(r.item);
    return {
      name: nameOf(r.item),
      reach: r.sessions / visits,
      left: (left.get(r.item) ?? 0) / visits,
      seconds: t && t.sessions > 0 ? t.value / t.sessions : null,
    };
  });
  const falls = sections.slice(1).flatMap((to, i) => {
    const from = sections[i];
    return from && from.reach - to.reach >= MIN_FALL
      ? [
          {
            from: from.name,
            to: to.name,
            before: from.reach,
            after: to.reach,
          },
        ]
      : [];
  });
  return {
    sections,
    clicks: sort(
      of(CRO_EVENTS.click).map((r) => ({
        name: r.item,
        share: r.sessions / visits,
      })),
      (a, b) => b.share - a.share,
    ).slice(0, 15),
    fields: sort(
      of(CRO_EVENTS.field).map((r) => ({ name: r.item, sessions: r.sessions })),
      (a, b) => b.sessions - a.sessions,
    ).slice(0, 8),
    biggestFall:
      sort(falls, (a, b) => b.before - b.after - (a.before - a.after))[0] ??
      null,
  };
}
