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
import { concludeExperiment, startExperiment } from "@/serverFunctions/seoLab";
import { METRIC_LABELS } from "@/shared/experiments/verdict";
import { ExperimentOpportunities } from "./ExperimentOpportunities";
import { Readout } from "./ExperimentReadout";
import { NewExperimentForm } from "./NewExperimentForm";
import { experimentsQuery, historyStatusQuery } from "./seoLabQueries";

const todayIso = () => new Date().toISOString().slice(0, 10);

type Experiment = NonNullable<
  ReturnType<typeof useExperimentList>["data"]
>[number];

function useExperimentList(projectId: string) {
  return useQuery(experimentsQuery(projectId));
}

const TONE: Record<string, string> = {
  good: "var(--o-good)",
  bad: "var(--o-bad)",
  neutral: "var(--o-ink-2)",
};

function nextCodeFor(list: Experiment[] | undefined): string {
  const used = new Set((list ?? []).map((e) => e.code.toUpperCase()));
  for (let n = 1; n < 1000; n += 1) {
    if (!used.has(`E${n}`)) return `E${n}`;
  }
  return "E";
}

function describe(
  name: string,
  s: { oldestDay: string | null; newestDay: string | null },
) {
  return s.oldestDay && s.newestDay
    ? `${name} ${s.oldestDay} to ${s.newestDay}`
    : `${name} not stored yet`;
}

function HistoryLine({ projectId }: { projectId: string }) {
  const history = useQuery(historyStatusQuery(projectId));
  if (!history.data) return null;
  const error = history.data.gsc.lastError ?? history.data.ga4.lastError;
  return (
    <p className="text-[12px] text-[var(--o-ink-3)]">
      Stored history: {describe("Search Console", history.data.gsc)};{" "}
      {describe("Analytics", history.data.ga4)}. It fills a stretch every few
      minutes and keeps growing each day.
      {error ? ` Last problem: ${error}` : ""}
    </p>
  );
}

export function ExperimentsPanel({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const experiments = useExperimentList(projectId);
  const [open, setOpen] = useState(false);
  const [showIdeas, setShowIdeas] = useState(false);
  const [prefill, setPrefill] = useState("");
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
          <>
            <Btn variant="secondary" onClick={() => setShowIdeas((v) => !v)}>
              {showIdeas ? "Hide ideas" : "Find pages worth testing"}
            </Btn>
            <Btn
              variant="secondary"
              onClick={() => {
                setPrefill("");
                setOpen((v) => !v);
              }}
            >
              {open ? "Close" : "New experiment"}
            </Btn>
          </>
        }
      />
      <p className="o-hint">
        Decide the pages, the control pages, the metric, the smallest change
        worth acting on and the rule before the change ships. The tool freezes
        the starting numbers, reads test against control, checks the result
        against the normal swing, and tells you what to do.
      </p>
      <HistoryLine projectId={projectId} />
      {showIdeas ? (
        <div className="mt-3">
          <ExperimentOpportunities
            projectId={projectId}
            onTest={(url) => {
              setPrefill(url);
              setOpen(true);
            }}
          />
        </div>
      ) : null}
      {open ? (
        <NewExperimentForm
          key={prefill}
          projectId={projectId}
          nextCode={nextCodeFor(experiments.data)}
          initialTest={prefill}
          onDone={async () => {
            setOpen(false);
            await refresh();
          }}
          onError={onError}
        />
      ) : null}
      {experiments.data && experiments.data.length === 0 && !open ? (
        <SectionMessage icon={FlaskIcon} title="No experiments yet" divider>
          Pick the page you want to improve, let the tool suggest similar pages
          to leave alone as a control, change one thing, and give it four weeks.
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
        Change: {experiment.change}. Decides on{" "}
        {METRIC_LABELS[experiment.metric]}, {experiment.windowDays} days, target{" "}
        {experiment.targetEffect ?? "default"}
        {experiment.metric === "position" ? " positions" : "%"}. Rule:{" "}
        {experiment.decisionRule}
      </p>
      <p className="break-all text-[12px] text-[var(--o-ink-3)]">
        Test: {experiment.testUrls.join(", ")}
        {experiment.controlUrls.length > 0
          ? ` | Control: ${experiment.controlUrls.join(", ")}`
          : " | No control pages"}
      </p>
      {experiment.status === "running" && experiment.reading ? (
        <p style={{ color: TONE[experiment.reading.tone] }}>
          <strong>{experiment.reading.headline}</strong>{" "}
          <span className="text-[12px] text-[var(--o-ink-3)]">
            (read {experiment.reading.takenAt.slice(0, 10)})
          </span>
        </p>
      ) : null}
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
          <span className="text-[12px] text-[var(--o-ink-3)]">
            Freezes the numbers from the {experiment.windowDays} days before.
          </span>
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
              onLedger={setResult}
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
