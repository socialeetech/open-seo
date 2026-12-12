import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FlaskIcon } from "@phosphor-icons/react";
import {
  Btn,
  Panel,
  PanelHead,
  SectionMessage,
} from "@/client/components/optic";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import {
  concludeExperiment,
  createExperiment,
  startExperiment,
} from "@/serverFunctions/seoLab";
import {
  EXPERIMENT_METRICS,
  type ExperimentMetric,
} from "@/types/schemas/seoLab";
import { experimentsQuery } from "./seoLabQueries";
import { Readout } from "./ExperimentReadout";

const todayIso = () => new Date().toISOString().slice(0, 10);
const urlLines = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

type Experiment = NonNullable<
  ReturnType<typeof useExperimentList>["data"]
>[number];

function useExperimentList(projectId: string) {
  return useQuery(experimentsQuery(projectId));
}

export function ExperimentsPanel({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const experiments = useExperimentList(projectId);
  const [open, setOpen] = useState(false);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["seoLab"] });
  const onError = (error: unknown) =>
    toast.error(getStandardErrorMessage(error));

  return (
    <Panel labelledBy="lab-experiments">
      <PanelHead
        id="lab-experiments"
        title="Experiments"
        count={experiments.data?.length}
        actions={
          <Btn variant="secondary" onClick={() => setOpen((v) => !v)}>
            {open ? "Close" : "New experiment"}
          </Btn>
        }
      />
      <p className="o-hint">
        Decide the pages, the control pages, the metric and the rule before the
        change ships. The readout shows test against control; you apply the
        rule.
      </p>
      {open ? (
        <NewExperimentForm
          projectId={projectId}
          onDone={async () => {
            setOpen(false);
            await refresh();
          }}
          onError={onError}
        />
      ) : null}
      {experiments.data && experiments.data.length === 0 && !open ? (
        <SectionMessage icon={FlaskIcon} title="No experiments yet" divider>
          Pick two similar pages, change one, leave the other alone, and wait at
          least 28 days.
        </SectionMessage>
      ) : null}
      <div className="mt-4 grid gap-4">
        {experiments.data?.map((experiment) => (
          <ExperimentCard
            key={experiment.id}
            projectId={projectId}
            experiment={experiment}
            refresh={refresh}
            onError={onError}
          />
        ))}
      </div>
    </Panel>
  );
}

function NewExperimentForm({
  projectId,
  onDone,
  onError,
}: {
  projectId: string;
  onDone: () => Promise<void>;
  onError: (error: unknown) => void;
}) {
  const [code, setCode] = useState("");
  const [hypothesis, setHypothesis] = useState("");
  const [change, setChange] = useState("");
  const [metric, setMetric] = useState<ExperimentMetric>("clicks");
  const [windowDays, setWindowDays] = useState(56);
  const [decisionRule, setDecisionRule] = useState("");
  const [testUrls, setTestUrls] = useState("");
  const [controlUrls, setControlUrls] = useState("");
  const create = useMutation({
    mutationFn: () =>
      createExperiment({
        data: {
          projectId,
          code,
          hypothesis,
          change,
          metric,
          windowDays,
          decisionRule,
          testUrls: urlLines(testUrls),
          controlUrls: urlLines(controlUrls),
        },
      }),
    onSuccess: onDone,
    onError,
  });
  return (
    <form
      className="mt-3 grid gap-3 sm:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        create.mutate();
      }}
    >
      <label className="grid gap-1 text-[12px]">
        Code
        <input
          className="o-input"
          value={code}
          maxLength={20}
          placeholder="E1"
          onChange={(e) => setCode(e.target.value)}
          required
        />
      </label>
      <label className="grid gap-1 text-[12px]">
        Metric
        <select
          className="o-input"
          value={metric}
          onChange={(e) =>
            setMetric(
              EXPERIMENT_METRICS.find((m) => m === e.target.value) ?? "clicks",
            )
          }
        >
          {EXPERIMENT_METRICS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-[12px] sm:col-span-2">
        Hypothesis
        <input
          className="o-input"
          value={hypothesis}
          maxLength={1000}
          onChange={(e) => setHypothesis(e.target.value)}
          required
        />
      </label>
      <label className="grid gap-1 text-[12px] sm:col-span-2">
        The change
        <input
          className="o-input"
          value={change}
          maxLength={2000}
          onChange={(e) => setChange(e.target.value)}
          required
        />
      </label>
      <label className="grid gap-1 text-[12px]">
        Test pages (one per line)
        <textarea
          className="o-input"
          rows={3}
          value={testUrls}
          onChange={(e) => setTestUrls(e.target.value)}
          required
        />
      </label>
      <label className="grid gap-1 text-[12px]">
        Control pages (one per line, left alone)
        <textarea
          className="o-input"
          rows={3}
          value={controlUrls}
          onChange={(e) => setControlUrls(e.target.value)}
        />
      </label>
      <label className="grid gap-1 text-[12px]">
        Days to run (14 to 180)
        <input
          className="o-input"
          type="number"
          min={14}
          max={180}
          value={windowDays}
          onChange={(e) => setWindowDays(Number(e.target.value))}
          required
        />
      </label>
      <label className="grid gap-1 text-[12px]">
        Decision rule
        <input
          className="o-input"
          value={decisionRule}
          maxLength={1000}
          placeholder="Test beats control by 10+ points"
          onChange={(e) => setDecisionRule(e.target.value)}
          required
        />
      </label>
      <div className="sm:col-span-2">
        <Btn type="submit" variant="primary" pending={create.isPending}>
          Save experiment
        </Btn>
      </div>
    </form>
  );
}

function ExperimentCard({
  projectId,
  experiment,
  refresh,
  onError,
}: {
  projectId: string;
  experiment: Experiment;
  refresh: () => Promise<unknown>;
  onError: (error: unknown) => void;
}) {
  const [startDate, setStartDate] = useState(todayIso());
  const [result, setResult] = useState("");
  const [showReadout, setShowReadout] = useState(false);
  const start = useMutation({
    mutationFn: () =>
      startExperiment({
        data: { projectId, experimentId: experiment.id, startDate },
      }),
    onSuccess: refresh,
    onError,
  });
  const conclude = useMutation({
    mutationFn: () =>
      concludeExperiment({
        data: { projectId, experimentId: experiment.id, result },
      }),
    onSuccess: refresh,
    onError,
  });

  return (
    <article className="grid gap-2 border-t border-[var(--o-slab-edge)] pt-4 text-[13px]">
      <h3 className="text-[15px] font-semibold">
        {experiment.code}{" "}
        <span className="text-[12px] font-normal text-[var(--o-ink-2)]">
          {experiment.status}
          {experiment.startDate ? ` since ${experiment.startDate}` : ""}
        </span>
      </h3>
      <p>{experiment.hypothesis}</p>
      <p className="text-[var(--o-ink-2)]">
        Change: {experiment.change}. Metric: {experiment.metric},{" "}
        {experiment.windowDays} days. Rule: {experiment.decisionRule}
      </p>
      <p className="break-all text-[12px] text-[var(--o-ink-3)]">
        Test: {experiment.testUrls.join(", ")}
        {experiment.controlUrls.length > 0
          ? ` | Control: ${experiment.controlUrls.join(", ")}`
          : " | No control pages"}
      </p>
      {experiment.status === "proposed" ? (
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid gap-1 text-[12px]">
            Went live
            <input
              className="o-input"
              type="date"
              max={todayIso()}
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </label>
          <Btn
            variant="primary"
            pending={start.isPending}
            onClick={() => start.mutate()}
          >
            Start the clock
          </Btn>
        </div>
      ) : null}
      {experiment.status === "running" ? (
        <>
          <div>
            <Btn variant="secondary" onClick={() => setShowReadout((v) => !v)}>
              {showReadout ? "Hide readout" : "Show readout"}
            </Btn>
          </div>
          {showReadout ? (
            <Readout
              projectId={projectId}
              experimentId={experiment.id}
              metric={experiment.metric}
            />
          ) : null}
          <label className="grid gap-1 text-[12px]">
            Result, including if it failed
            <textarea
              className="o-input"
              rows={2}
              value={result}
              maxLength={3000}
              onChange={(e) => setResult(e.target.value)}
            />
          </label>
          <div>
            <Btn
              variant="secondary"
              disabled={result.trim().length < 3}
              pending={conclude.isPending}
              onClick={() => conclude.mutate()}
            >
              Conclude
            </Btn>
          </div>
        </>
      ) : null}
      {experiment.status === "concluded" ? (
        <p>
          <strong>Result:</strong> {experiment.result}
        </p>
      ) : null}
    </article>
  );
}
