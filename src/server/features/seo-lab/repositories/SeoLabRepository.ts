import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  projectChangeLog,
  projectExperimentPages,
  projectExperiments,
} from "@/db/schema";
import type {
  ChangeCategory,
  ExperimentMetric,
  ExperimentStatus,
} from "@/types/schemas/seoLab";

// Backing store for the SEO Lab. Every read and write is scoped by projectId so
// one project can never see or change another's rows.

type Author = "user" | "sam" | "mcp";

async function listChanges(projectId: string) {
  return db
    .select()
    .from(projectChangeLog)
    .where(eq(projectChangeLog.projectId, projectId))
    .orderBy(
      desc(projectChangeLog.changeDate),
      desc(projectChangeLog.createdAt),
    );
}

async function insertChange(input: {
  projectId: string;
  changeDate: string;
  url: string | null;
  category: ChangeCategory;
  summary: string;
  createdBy: Author;
  // Set when the entry comes from something that can run twice (a ticked-off
  // task), so the second run adds nothing.
  externalId?: string;
}) {
  const id = crypto.randomUUID();
  await db
    .insert(projectChangeLog)
    .values({ id, ...input })
    .onConflictDoNothing();
  return id;
}

async function deleteChange(projectId: string, changeId: string) {
  await db
    .delete(projectChangeLog)
    .where(
      and(
        eq(projectChangeLog.projectId, projectId),
        eq(projectChangeLog.id, changeId),
      ),
    );
}

async function listExperiments(projectId: string) {
  const experiments = await db
    .select()
    .from(projectExperiments)
    .where(eq(projectExperiments.projectId, projectId))
    .orderBy(asc(projectExperiments.code));
  if (experiments.length === 0) return [];
  const pages = await db
    .select()
    .from(projectExperimentPages)
    .where(
      inArray(
        projectExperimentPages.experimentId,
        experiments.map((e) => e.id),
      ),
    );
  return experiments.map((experiment) => ({
    ...experiment,
    testUrls: pages
      .filter((p) => p.experimentId === experiment.id && p.role === "test")
      .map((p) => p.url),
    controlUrls: pages
      .filter((p) => p.experimentId === experiment.id && p.role === "control")
      .map((p) => p.url),
  }));
}

async function getExperiment(projectId: string, experimentId: string) {
  const all = await listExperiments(projectId);
  return all.find((e) => e.id === experimentId) ?? null;
}

async function insertExperiment(input: {
  projectId: string;
  code: string;
  hypothesis: string;
  change: string;
  metric: ExperimentMetric;
  windowDays: number;
  decisionRule: string;
  targetEffect?: number | null;
  valuePerConversion?: number | null;
  testUrls: string[];
  controlUrls: string[];
  createdBy: Author;
}) {
  const { testUrls, controlUrls, ...fields } = input;
  const id = crypto.randomUUID();
  await db
    .insert(projectExperiments)
    .values({ id, status: "proposed", ...fields });
  const pageRows = [
    ...testUrls.map((url) => ({ url, role: "test" as const })),
    ...controlUrls.map((url) => ({ url, role: "control" as const })),
  ].map((page) => ({ id: crypto.randomUUID(), experimentId: id, ...page }));
  // D1 caps bound parameters per statement, so insert pages in small chunks.
  for (let i = 0; i < pageRows.length; i += 10) {
    await db.insert(projectExperimentPages).values(pageRows.slice(i, i + 10));
  }
  return id;
}

async function updateExperiment(
  projectId: string,
  experimentId: string,
  patch: {
    status?: ExperimentStatus;
    startDate?: string;
    result?: string;
    baselineJson?: string;
    readoutJson?: string;
    readoutAt?: string;
  },
) {
  await db
    .update(projectExperiments)
    .set({ ...patch, updatedAt: new Date().toISOString() })
    .where(
      and(
        eq(projectExperiments.projectId, projectId),
        eq(projectExperiments.id, experimentId),
      ),
    );
}

/** Running experiments across projects, oldest reading first, for the daily
 *  refresh. */
async function listRunning(limit: number) {
  return db
    .select()
    .from(projectExperiments)
    .where(eq(projectExperiments.status, "running"))
    .orderBy(asc(projectExperiments.readoutAt))
    .limit(limit);
}

export const SeoLabRepository = {
  listRunning,
  listChanges,
  insertChange,
  deleteChange,
  listExperiments,
  getExperiment,
  insertExperiment,
  updateExperiment,
};
