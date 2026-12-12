import type { Finding } from "@/shared/local-seo-audit/types";
import type { TaskDraft, TaskSource } from "@/shared/seo-tasks/types";

// Small helpers shared by every local task generator, so keys, wording of the
// location prefix and the severity scale are the same everywhere.

export type LocalScope = {
  trackerId: string;
  /** Put before each title when one list covers several locations. */
  label: string | null;
  /** The site the location links to, for tasks that belong on a page. */
  website: string | null;
};

const SEVERITY: Record<Finding["severity"], number> = {
  high: 80,
  medium: 55,
  low: 30,
};

export function localKey(scope: LocalScope, ...parts: string[]): string {
  return ["local", scope.trackerId, ...parts].join(":");
}

/** The tracker a local task key belongs to, or null for any other key. */
export function trackerOfKey(key: string): string | null {
  const [head, id] = key.split(":");
  return head === "local" && id ? id : null;
}

export function titled(scope: LocalScope, title: string): string {
  return scope.label ? `${scope.label}: ${title}` : title;
}

export function draftOf(
  scope: LocalScope,
  input: {
    id: string;
    type: string;
    source: TaskSource;
    title: string;
    detail: string;
    steps: string[];
    evidence: string[];
    expect: string;
    priority: number;
    query?: string | null;
    url?: string | null;
  },
): TaskDraft {
  return {
    key: localKey(scope, input.id),
    category: "local",
    type: input.type,
    source: input.source,
    title: titled(scope, input.title),
    detail: input.detail,
    steps: input.steps,
    evidence: input.evidence,
    expect: input.expect,
    url: input.url ?? null,
    query: input.query ?? null,
    priority: Math.max(0, Math.min(100, Math.round(input.priority))),
    estClicks: null,
  };
}

const BASIS_NOTE: Record<Finding["basis"], string> = {
  google: "Based on Google's own guidance.",
  practice: "Common practice, not a Google rule.",
  data: "Based on this business's own numbers.",
};

/** A finding from the profile review or the website check becomes a task. */
export function taskFromFinding(
  scope: LocalScope,
  source: "gbp" | "web",
  finding: Finding,
): TaskDraft {
  const evidence = [finding.evidence, BASIS_NOTE[finding.basis]];
  return draftOf(scope, {
    id: `${source}:${finding.id}`,
    type: source === "gbp" ? "local-profile" : "local-website",
    source,
    title: finding.title,
    detail: finding.evidence,
    steps: finding.steps,
    evidence,
    expect:
      source === "gbp"
        ? "The profile check no longer flags this."
        : "The website check no longer flags this.",
    priority: SEVERITY[finding.severity],
    query: finding.keyword,
    url: source === "web" ? scope.website : null,
  });
}

export type LocalTasks = {
  drafts: TaskDraft[];
  detectedKeys: string[];
  /** Sources read in full this time, so their fixed tasks may close. */
  completeSources: TaskSource[];
};
