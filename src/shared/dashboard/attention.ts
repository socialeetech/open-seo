import { sort } from "remeda";
import { scoreOf, type MonthlyRow } from "./monthly";
import type { Trends } from "./trends";

// The short list at the top of the dashboard: what moved, what is waiting on
// someone, and what needs connecting. Ordered so the worst news comes first.

export type AttentionLevel = "bad" | "warn" | "good" | "info";
export type AttentionArea =
  | "search"
  | "pages"
  | "tasks"
  | "lab"
  | "targets"
  | "setup"
  | "local";

export type AttentionItem = {
  id: string;
  level: AttentionLevel;
  area: AttentionArea;
  title: string;
  detail: string;
};

export type ExperimentSignal = {
  code: string;
  kind: string;
  tone: string;
  headline: string;
};

export type Signals = {
  rows: MonthlyRow[];
  queryTrends: Trends | null;
  tasks: { open: number; high: number; doneThisMonth: number } | null;
  experiments: { ready: ExperimentSignal[]; running: number } | null;
  targets: { behind: string[]; reached: string[] } | null;
  missing: string[];
  /** Connected once, but Google no longer accepts the sign-in. */
  reconnect: string[];
};

const ORDER: Record<AttentionLevel, number> = {
  bad: 0,
  warn: 1,
  info: 2,
  good: 3,
};

const count = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

function movement(rows: MonthlyRow[]): AttentionItem[] {
  const out: AttentionItem[] = [];
  for (const row of rows) {
    if (row.unit !== "count") continue;
    const score = scoreOf(row);
    if (score.change === null || score.previous === null) continue;
    // Small bases swing wildly; only call out numbers with some weight.
    if (score.previous < 50) continue;
    const area = row.group === "local" ? "local" : "search";
    if (score.change <= -15) {
      out.push({
        id: `drop-${row.id}`,
        level: "bad",
        area,
        title: `${row.label} down ${Math.abs(score.change)}%`,
        detail: "Against last month, judged on this month's pace.",
      });
    } else if (score.change >= 20) {
      out.push({
        id: `gain-${row.id}`,
        level: "good",
        area,
        title: `${row.label} up ${score.change}%`,
        detail: "Ahead of last month on this month's pace.",
      });
    }
  }
  return out;
}

export function buildAttention(signals: Signals): AttentionItem[] {
  const items: AttentionItem[] = [];
  // First, since every other number is stale until it's fixed.
  if (signals.reconnect.length > 0) {
    items.push({
      id: "reconnect",
      level: "bad",
      area: "setup",
      title: `Reconnect ${signals.reconnect.join(" and ")}`,
      detail:
        "Google no longer accepts the saved sign-in, so no new numbers are coming in.",
    });
  }
  items.push(...movement(signals.rows));
  const { queryTrends, tasks, experiments, targets } = signals;

  if (queryTrends) {
    if (queryTrends.lost.length > 0) {
      items.push({
        id: "lost-queries",
        level: "bad",
        area: "search",
        title: `${count(queryTrends.lost.length, "search that brought clicks has", "searches that brought clicks have")} stopped`,
        detail: `Biggest: "${queryTrends.lost[0]?.key ?? ""}". Check the page still answers it.`,
      });
    }
    if (queryTrends.falling.length > 0) {
      items.push({
        id: "falling-queries",
        level: "warn",
        area: "search",
        title: `${count(queryTrends.falling.length, "search is", "searches are")} losing clicks`,
        detail: `Biggest: "${queryTrends.falling[0]?.key ?? ""}".`,
      });
    }
    if (queryTrends.new.length > 0) {
      items.push({
        id: "new-queries",
        level: "good",
        area: "search",
        title: `${count(queryTrends.new.length, "new search", "new searches")} showing your site`,
        detail: `Top: "${queryTrends.new[0]?.key ?? ""}". Worth a page or a section if it fits.`,
      });
    }
    if (queryTrends.rising.length > 0) {
      items.push({
        id: "rising-queries",
        level: "good",
        area: "search",
        title: `${count(queryTrends.rising.length, "search is", "searches are")} rising`,
        detail: `Top: "${queryTrends.rising[0]?.key ?? ""}".`,
      });
    }
  }

  if (experiments) {
    for (const ready of experiments.ready) {
      const level: AttentionLevel =
        ready.tone === "bad" ? "bad" : ready.tone === "good" ? "good" : "info";
      items.push({
        id: `exp-${ready.code}`,
        level,
        area: "lab",
        title: `Experiment ${ready.code}: ${ready.headline}`,
        detail: "Open it in SEO Lab to see the evidence and decide.",
      });
    }
  }

  if (targets) {
    if (targets.behind.length > 0) {
      items.push({
        id: "targets-behind",
        level: "warn",
        area: "targets",
        title: `${count(targets.behind.length, "target is", "targets are")} behind pace`,
        detail: targets.behind.slice(0, 3).join(", "),
      });
    }
    if (targets.reached.length > 0) {
      items.push({
        id: "targets-reached",
        level: "good",
        area: "targets",
        title: `${count(targets.reached.length, "target", "targets")} reached`,
        detail: targets.reached.slice(0, 3).join(", "),
      });
    }
  }

  if (tasks && tasks.high > 0) {
    items.push({
      id: "tasks-high",
      level: "warn",
      area: "tasks",
      title: `${count(tasks.high, "high-priority task", "high-priority tasks")} open`,
      detail: `${tasks.open} open in all. ${tasks.doneThisMonth} done this month.`,
    });
  }

  if (signals.missing.length > 0) {
    items.push({
      id: "missing",
      level: "info",
      area: "setup",
      title: "Some sources aren't connected",
      detail: `${signals.missing.join(", ")}. Their numbers will fill in once connected.`,
    });
  }

  return sort(
    items.map((entry, index) => ({ entry, index })),
    (a, b) => ORDER[a.entry.level] - ORDER[b.entry.level] || a.index - b.index,
  ).map(({ entry }) => entry);
}
