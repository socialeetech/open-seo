import { isUniqueViolation } from "@/db/isUniqueViolation";
import { GSC_DATA_LAG_DAYS } from "@/server/features/gsc/searchAnalytics";
import { GscService } from "@/server/features/gsc/services/GscService";
import { SeoLabRepository } from "@/server/features/seo-lab/repositories/SeoLabRepository";
import {
  groupChange,
  resolveWindows,
  shiftDay,
  testMinusControl,
  totalsForUrls,
} from "@/server/features/seo-lab/services/experimentReadout";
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
  testUrls: string[];
  controlUrls: string[];
  createdBy: Author;
}) {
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
  await SeoLabRepository.updateExperiment(projectId, experimentId, {
    status: "running",
    startDate,
  });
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

/** Test vs control numbers for the same-length windows before and after the
 *  start date, plus any logged changes that landed inside the span (the usual
 *  reason a result can't be trusted). */
async function getReadout(projectId: string, experimentId: string) {
  const experiment = await requireExperiment(projectId, experimentId);
  if (!experiment.startDate) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Start the experiment first: the readout needs the day the change went live.",
    );
  }
  const lastDataDay = shiftDay(today(), -GSC_DATA_LAG_DAYS);
  const windows = resolveWindows({
    startDate: experiment.startDate,
    windowDays: experiment.windowDays,
    lastDataDay,
  });
  if (!windows) {
    return { experiment, ready: false as const, windows: null };
  }
  const [pre, post] = await Promise.all(
    [windows.pre, windows.post].map((range) =>
      GscService.getPerformance({
        projectId,
        dimensions: ["page"],
        startDate: range.startDate,
        endDate: range.endDate,
        rowLimit: 25_000,
        dataState: "final",
      }),
    ),
  );
  const test = groupChange(
    totalsForUrls(pre.rows, experiment.testUrls),
    totalsForUrls(post.rows, experiment.testUrls),
  );
  const control =
    experiment.controlUrls.length > 0
      ? groupChange(
          totalsForUrls(pre.rows, experiment.controlUrls),
          totalsForUrls(post.rows, experiment.controlUrls),
        )
      : null;
  const changes = await SeoLabRepository.listChanges(projectId);
  const touched = new Set([...experiment.testUrls, ...experiment.controlUrls]);
  const overlappingChanges = changes.filter(
    (change) =>
      change.changeDate >= windows.pre.startDate &&
      change.changeDate <= windows.post.endDate &&
      (change.url === null || touched.has(change.url)),
  );
  return {
    experiment,
    ready: true as const,
    complete: windows.complete,
    windows,
    test,
    control,
    testMinusControl: testMinusControl(experiment.metric, test, control),
    overlappingChanges,
  };
}

export const SeoLabService = {
  listChanges: SeoLabRepository.listChanges,
  addChange,
  deleteChange: SeoLabRepository.deleteChange,
  listExperiments: SeoLabRepository.listExperiments,
  createExperiment,
  startExperiment,
  concludeExperiment,
  getReadout,
};
