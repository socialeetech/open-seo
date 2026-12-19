import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Btn } from "@/client/components/optic";
import {
  createExperiment,
  suggestExperimentControls,
} from "@/serverFunctions/seoLab";
import { DEFAULT_TARGETS, METRIC_LABELS } from "@/shared/experiments/verdict";
import {
  EXPERIMENT_METRICS,
  type ExperimentMetric,
} from "@/types/schemas/seoLab";

const urlLines = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

const UNIT: Record<ExperimentMetric, string> = {
  clicks: "%",
  impressions: "%",
  conversion_rate: "%",
  engagement_rate: "%",
  position: "positions",
};

function defaultRule(metric: ExperimentMetric, target: number) {
  if (metric === "position") {
    return `Test improves by ${target}+ positions more than control, and clearly more than the normal swing`;
  }
  return `${METRIC_LABELS[metric]} up ${target}%+ against control, beyond the normal swing, with no loss in search clicks`;
}

export function NewExperimentForm({
  projectId,
  nextCode,
  initialTest,
  onDone,
  onError,
}: {
  projectId: string;
  nextCode: string;
  initialTest: string;
  onDone: () => Promise<void>;
  onError: (error: unknown) => void;
}) {
  const [code, setCode] = useState(nextCode);
  const [hypothesis, setHypothesis] = useState("");
  const [change, setChange] = useState("");
  const [metric, setMetric] = useState<ExperimentMetric>(
    initialTest ? "conversion_rate" : "clicks",
  );
  const [windowDays, setWindowDays] = useState(28);
  const [target, setTarget] = useState<string>("");
  const [value, setValue] = useState("");
  const [rule, setRule] = useState("");
  const [testUrls, setTestUrls] = useState(initialTest);
  const [controlUrls, setControlUrls] = useState("");
  const targetNumber =
    target.trim() === "" ? DEFAULT_TARGETS[metric] : Number(target);
  const suggest = useMutation({
    mutationFn: () =>
      suggestExperimentControls({
        data: { projectId, testUrls: urlLines(testUrls) },
      }),
    onSuccess: (result) => {
      if (result.urls.length === 0) {
        toast.message(
          "No similar pages found yet. History may still be filling, or no page matches the test page's size.",
        );
        return;
      }
      setControlUrls(result.urls.join("\n"));
    },
    onError,
  });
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
          decisionRule: rule.trim() || defaultRule(metric, targetNumber),
          targetEffect: Number.isFinite(targetNumber)
            ? targetNumber
            : undefined,
          valuePerConversion:
            metric === "conversion_rate" && value.trim() !== ""
              ? Number(value)
              : undefined,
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
          onChange={(e) => setCode(e.target.value)}
          required
        />
      </label>
      <label className="grid gap-1 text-[12px]">
        What decides it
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
              {METRIC_LABELS[m]}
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
          placeholder="Cutting the form to 3 fields will lift enquiries because..."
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
      <div className="grid gap-1 text-[12px]">
        <label className="grid gap-1">
          Control pages (one per line, left alone)
          <textarea
            className="o-input"
            rows={3}
            value={controlUrls}
            onChange={(e) => setControlUrls(e.target.value)}
          />
        </label>
        <div>
          <Btn
            variant="secondary"
            disabled={urlLines(testUrls).length === 0}
            pending={suggest.isPending}
            onClick={() => suggest.mutate()}
          >
            Suggest similar pages
          </Btn>
        </div>
      </div>
      <label className="grid gap-1 text-[12px]">
        Days to run (whole weeks read best)
        <input
          className="o-input"
          type="number"
          min={14}
          max={180}
          step={7}
          value={windowDays}
          onChange={(e) => setWindowDays(Number(e.target.value))}
          required
        />
      </label>
      <label className="grid gap-1 text-[12px]">
        Smallest change worth acting on ({UNIT[metric]})
        <input
          className="o-input"
          type="number"
          min={0.1}
          step={0.1}
          value={target}
          placeholder={String(DEFAULT_TARGETS[metric])}
          onChange={(e) => setTarget(e.target.value)}
        />
      </label>
      {metric === "conversion_rate" ? (
        <label className="grid gap-1 text-[12px]">
          What one key event is worth (optional)
          <input
            className="o-input"
            type="number"
            min={0}
            value={value}
            placeholder="e.g. 2500 per lead"
            onChange={(e) => setValue(e.target.value)}
          />
        </label>
      ) : null}
      <label className="grid gap-1 text-[12px] sm:col-span-2">
        Decision rule, written before the change ships
        <input
          className="o-input"
          value={rule}
          maxLength={1000}
          placeholder={defaultRule(metric, targetNumber)}
          onChange={(e) => setRule(e.target.value)}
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
