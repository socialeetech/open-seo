import { pathOf } from "./ctr";
import type {
  Conflict,
  Decay,
  Opportunity,
  PlanGroup,
  PlanTask,
} from "./types";

export const GROUP_LABEL: Record<PlanGroup, string> = {
  optimise: "Improve existing pages",
  create: "Create missing content",
  consolidate: "Fix overlapping pages",
  refresh: "Refresh pages losing traffic",
  links: "Add internal links",
};

const LIMITS: Record<PlanGroup, number> = {
  optimise: 8,
  create: 6,
  consolidate: 4,
  refresh: 5,
  links: 5,
};

export const GROUP_ORDER: PlanGroup[] = [
  "optimise",
  "create",
  "consolidate",
  "refresh",
  "links",
];

function optimiseTasks(opps: Opportunity[]): PlanTask[] {
  return opps
    .filter((o) => o.kind !== "create")
    .slice(0, LIMITS.optimise)
    .map((o) => ({
      id: `optimise:${o.id}`,
      group: "optimise" as const,
      title: `${o.kind === "ctr" ? "Rewrite the snippet" : "Push"} "${o.query}"`,
      detail: o.action,
      priority: o.priority,
      estClicks: o.estClicks,
    }));
}

function createTasks(opps: Opportunity[]): PlanTask[] {
  return opps
    .filter((o) => o.kind === "create")
    .slice(0, LIMITS.create)
    .map((o) => ({
      id: `create:${o.id}`,
      group: "create" as const,
      title: `Create content for "${o.query}"`,
      detail: o.action,
      priority: o.priority,
      estClicks: o.estClicks,
    }));
}

function consolidateTasks(conflicts: Conflict[]): PlanTask[] {
  return conflicts.slice(0, LIMITS.consolidate).map((c) => ({
    id: `consolidate:${c.id}`,
    group: "consolidate" as const,
    title: `Sort out ${c.pages.map((p) => pathOf(p.page)).join(" and ")}`,
    detail: c.advice,
    priority: c.priority,
    estClicks: null,
  }));
}

function refreshTasks(decay: Decay[]): PlanTask[] {
  return decay.slice(0, LIMITS.refresh).map((d) => ({
    id: `refresh:${d.page}`,
    group: "refresh" as const,
    title: `Refresh ${pathOf(d.page)} (${d.changePct}% clicks)`,
    detail: d.advice,
    priority: d.priority,
    estClicks: Math.max(0, d.clicksBefore - d.clicksNow),
  }));
}

function linkTasks(opps: Opportunity[]): PlanTask[] {
  const seen = new Set<string>();
  const out: PlanTask[] = [];
  for (const o of opps) {
    if (o.kind === "create" || !o.page || seen.has(o.page)) continue;
    seen.add(o.page);
    out.push({
      id: `links:${o.page}`,
      group: "links",
      title: `Link to ${pathOf(o.page)}`,
      detail: `Add two or three plain links to ${pathOf(o.page)} from related pages, using the words people search ("${o.query}") as the link text. The Link map shows which pages are closest.`,
      priority: Math.max(0, o.priority - 5),
      estClicks: null,
    });
    if (out.length >= LIMITS.links) break;
  }
  return out;
}

/** The month's work, in the order a manager would hand it out. */
export function buildPlan(input: {
  opportunities: Opportunity[];
  conflicts: Conflict[];
  decay: Decay[];
}): PlanTask[] {
  return [
    ...optimiseTasks(input.opportunities),
    ...createTasks(input.opportunities),
    ...consolidateTasks(input.conflicts),
    ...refreshTasks(input.decay),
    ...linkTasks(input.opportunities),
  ];
}
