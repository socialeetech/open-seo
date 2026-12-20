import { sort } from "remeda";
import { type MonthCell, type MonthlyRow } from "./monthly";

// Month on month, consolidated: rows that measure the same thing on different
// properties or sources (Search Console properties and Bing clicks, say) add
// up into one row. The parts stay on the row as `members`, so a detail page can
// split the total back out.

export type FamilyInfo = {
  label: string;
  group: MonthlyRow["group"];
  /** Sum the members, or show the first (an average can't be added). */
  mode: "sum" | "first";
};

export const FAMILIES: Record<string, FamilyInfo> = {
  "search-clicks": { label: "Search clicks", group: "search", mode: "sum" },
  "search-impressions": {
    label: "Search impressions",
    group: "search",
    mode: "sum",
  },
  position: {
    label: "Average position (main website)",
    group: "search",
    mode: "first",
  },
  visits: { label: "Website visits", group: "site", mode: "sum" },
  organic: { label: "Organic visitors", group: "site", mode: "sum" },
  keyevents: { label: "Key events (leads, sales)", group: "site", mode: "sum" },
  "ai-visits": { label: "Visits from AI assistants", group: "ai", mode: "sum" },
  "gbp-views": {
    label: "Profile views on Search and Maps",
    group: "local",
    mode: "sum",
  },
  "gbp-calls": { label: "Calls from profiles", group: "local", mode: "sum" },
  "gbp-web": {
    label: "Website clicks from profiles",
    group: "local",
    mode: "sum",
  },
  "gbp-directions": {
    label: "Direction requests",
    group: "local",
    mode: "sum",
  },
  "channel-views": {
    label: "Views from other channels",
    group: "channels",
    mode: "sum",
  },
  "channel-clicks": {
    label: "Clicks from other channels",
    group: "channels",
    mode: "sum",
  },
};

const GROUP_ORDER: MonthlyRow["group"][] = [
  "search",
  "site",
  "ai",
  "local",
  "channels",
];
const FAMILY_ORDER = Object.keys(FAMILIES);

export type ConsolidatedRow = MonthlyRow & {
  members: MonthlyRow[];
};

function sumCells(members: MonthlyRow[]): MonthCell[] {
  const first = members[0];
  if (!first) return [];
  return first.months.map((cell, index) => {
    let value = 0;
    let pace = 0;
    let anyPace = false;
    let days = 0;
    let partial = false;
    for (const member of members) {
      const at = member.months[index];
      if (!at) continue;
      value += at.value;
      pace += at.pace ?? at.value;
      anyPace ||= at.pace !== null;
      days = Math.max(days, at.days);
      partial ||= at.partial;
    }
    return {
      month: cell.month,
      value,
      partial,
      pace: anyPace ? Math.round(pace) : null,
      days,
    };
  });
}

export function consolidate(rows: MonthlyRow[]): ConsolidatedRow[] {
  const byFamily = new Map<string, MonthlyRow[]>();
  for (const row of rows) {
    const list = byFamily.get(row.family) ?? [];
    list.push(row);
    byFamily.set(row.family, list);
  }
  const out: ConsolidatedRow[] = [];
  for (const [family, members] of byFamily) {
    const info = FAMILIES[family];
    const head = members[0];
    if (!head) continue;
    const sources = [...new Set(members.map((m) => m.source))].join(" + ");
    out.push({
      id: family,
      family,
      label: info?.label ?? head.label,
      group: info?.group ?? head.group,
      source: sources,
      unit: head.unit,
      lowerIsBetter: head.lowerIsBetter,
      months:
        info?.mode === "first" || members.length === 1
          ? head.months
          : sumCells(members),
      members,
    });
  }
  return sort(out, (a, b) => {
    const group = GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group);
    if (group !== 0) return group;
    return FAMILY_ORDER.indexOf(a.family) - FAMILY_ORDER.indexOf(b.family);
  });
}

const latestFigure = (m: MonthlyRow) => {
  const last = m.months[m.months.length - 1];
  return last ? (last.pace ?? last.value) : 0;
};

/** What each member added to the latest month, as a share of the total. */
export function sharesOf(
  row: ConsolidatedRow,
): { id: string; share: number | null }[] {
  const total = row.members.reduce((a, m) => a + latestFigure(m), 0);
  return row.members.map((m) => ({
    id: m.id,
    share:
      row.unit === "count" && total > 0
        ? Math.round((latestFigure(m) / total) * 1000) / 10
        : null,
  }));
}
