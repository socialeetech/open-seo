import { isUniqueViolation } from "@/db/isUniqueViolation";
import { Ga4ConnectionRepository } from "@/server/features/ga4/repositories/Ga4ConnectionRepository";
import { GscConnectionRepository } from "@/server/features/gsc/repositories/GscConnectionRepository";
import { SeoLabRepository } from "@/server/features/seo-lab/repositories/SeoLabRepository";
import { freezeBaseline } from "@/server/features/seo-lab/services/ExperimentData";
import {
  runReadout,
  summariseStored,
} from "@/server/features/seo-lab/services/ExperimentReadoutService";
import { baselineRange } from "@/shared/experiments/windows";
import { AppError } from "@/server/lib/errors";
import type { ChangeCategory, ExperimentMetric } from "@/types/schemas/seoLab";

type Author = "user" | "sam" | "mcp";

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

async function addChange(input: {
  projectId: string;
  changeDate: string;
  url: string | null;
  category: ChangeCategory;
  summary: string;
  createdBy: Author;
}) {
  if (input.changeDate > today()) {
    throw new AppError(
      "VALIDATION_ERROR",
      "A change can't be dated in the future. Log it once it has shipped.",
    );
  }
  return { id: await SeoLabRepository.insertChange(input) };
}

async function createExperiment(input: {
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
  const needsAnalytics =
    input.metric === "conversion_rate" || input.metric === "engagement_rate";
  const connected = needsAnalytics
    ? await Ga4ConnectionRepository.getByProjectId(input.projectId)
    : await GscConnectionRepository.getByProjectId(input.projectId);
  if (!connected) {
    throw new AppError(
      "VALIDATION_ERROR",
      needsAnalytics
        ? "Connect Google Analytics first: conversion and engagement need it."
        : "Connect Search Console first: this metric needs it.",
    );
  }
  try {
    return { id: await SeoLabRepository.insertExperiment(input) };
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError(
        "CONFLICT",
        `An experiment with code ${input.code} already exists, or a page is listed twice.`,
      );
    }
    throw error;
  }
}

async function requireExperiment(projectId: string, experimentId: string) {
  const experiment = await SeoLabRepository.getExperiment(
    projectId,
    experimentId,
  );
  if (!experiment) throw new AppError("NOT_FOUND", "Experiment not found.");
  return experiment;
}

async function startExperiment(
  projectId: string,
  experimentId: string,
  startDate: string,
) {
  const experiment = await requireExperiment(projectId, experimentId);
  if (experiment.status !== "proposed") {
    throw new AppError(
      "CONFLICT",
      "Only a proposed experiment can be started.",
    );
  }
  if (startDate > today()) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Start the clock on the day the change actually went live, not in the future.",
    );
  }
  // Freeze the starting line now: the numbers and page state before the
  // change, so later restatements by Google can't move it.
  const baseline = await freezeBaseline({
    projectId,
    before: baselineRange(startDate, experiment.windowDays),
    windowDays: experiment.windowDays,
    testUrls: experiment.testUrls,
    controlUrls: experiment.controlUrls,
  });
  await SeoLabRepository.updateExperiment(projectId, experimentId, {
    status: "running",
    startDate,
    baselineJson: JSON.stringify(baseline),
  });
  return {
    frozen: { gsc: baseline.covered.gsc, ga4: baseline.covered.ga4 },
  };
}

async function concludeExperiment(
  projectId: string,
  experimentId: string,
  result: string,
) {
  const experiment = await requireExperiment(projectId, experimentId);
  if (experiment.status === "concluded") {
    throw new AppError("CONFLICT", "This experiment is already concluded.");
  }
  await SeoLabRepository.updateExperiment(projectId, experimentId, {
    status: "concluded",
    result,
  });
}

/** Read an experiment now and keep the reading, so the list shows where each
 *  one stands without recomputing. */
async function getReadout(projectId: string, experimentId: string) {
  const experiment = await requireExperiment(projectId, experimentId);
  const payload = await runReadout(experiment);
  if (payload.ready) {
    await SeoLabRepository.updateExperiment(projectId, experimentId, {
      readoutJson: JSON.stringify(payload),
      readoutAt: payload.takenAt,
    });
  }
  return payload;
}

async function listExperiments(projectId: string) {
  const all = await SeoLabRepository.listExperiments(projectId);
  return all.map(({ baselineJson, readoutJson, ...experiment }) => ({
    ...experiment,
    frozenOn: baselineJson ? experiment.startDate : null,
    reading: summariseStored(readoutJson),
  }));
}

/** From the daily scheduler: refresh the reading of running experiments so a
 *  finished window is waiting with a recommendation. A few per run. */
async function refreshRunning(limit = 3) {
  const running = await SeoLabRepository.listRunning(limit);
  for (const row of running) {
    try {
      const experiment = await SeoLabRepository.getExperiment(
        row.projectId,
        row.id,
      );
      if (!experiment) continue;
      const payload = await runReadout(experiment);
      if (payload.ready) {
        await SeoLabRepository.updateExperiment(row.projectId, row.id, {
          readoutJson: JSON.stringify(payload),
          readoutAt: payload.takenAt,
        });
      }
    } catch (error) {
      console.error("[cron] Experiment refresh failed:", row.id, error);
    }
  }
}

export const SeoLabService = {
  listChanges: SeoLabRepository.listChanges,
  addChange,
  deleteChange: SeoLabRepository.deleteChange,
  listExperiments,
  refreshRunning,
  createExperiment,
  startExperiment,
  concludeExperiment,
  getReadout,
};
