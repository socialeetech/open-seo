import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { Btn, CopyButton } from "@/client/components/optic";
import type { Effect } from "@/shared/experiments/readout";
import { METRIC_LABELS, type Verdict } from "@/shared/experiments/verdict";
import type { ExperimentMetric } from "@/types/schemas/seoLab";
import { ExperimentSegments } from "./ExperimentSegments";
import {
  effectText,
  fmtCount,
  fmtMoney,
  GUARDRAIL_NAMES,
  normalSwing,
  windowValue,
} from "./readoutFormat";
import { readoutQuery } from "./seoLabQueries";

const TONE: Record<Verdict["tone"], string> = {
  good: "var(--o-good)",
  bad: "var(--o-bad)",
  neutral: "var(--o-ink-2)",
};

export function Readout({
  projectId,
  experimentId,
  metric,
  onLedger,
}: {
  projectId: string;
  experimentId: string;
  metric: ExperimentMetric;
  onLedger: (text: string) => void;
}) {
  const query = useQuery(readoutQuery(projectId, experimentId));
  if (query.isPending) {
    return <p className="o-hint">Reading the stored history...</p>;
  }
  if (query.isError) {
    return <p className="o-hint">{getStandardErrorMessage(query.error)}</p>;
  }
  const data = query.data;
  if (!data.ready) return <p className="o-hint">{data.reason}</p>;
  const { verdict, primary } = data;
  return (
    <div className="grid gap-3">
      <VerdictCard verdict={verdict} />
      <Evidence
        primary={primary}
        windows={data.windows}
        metricLabel={METRIC_LABELS[metric]}
      />
      <NormalAndPower primary={primary} verdict={verdict} />
      {data.guardrails.length > 0 ? (
        <Guardrails guardrails={data.guardrails} />
      ) : null}
      {data.overlappingChanges.length > 0 ? (
        <p className="text-[12px] text-[var(--o-ink-2)]">
          Other changes logged in this span, which can cloud the result:{" "}
          {data.overlappingChanges
            .map((c) => `${c.changeDate} ${c.summary}`)
            .join("; ")}
        </p>
      ) : null}
      <details className="text-[12px]">
        <summary className="cursor-pointer text-[var(--o-ink-2)]">
          How sure can we be ({verdict.confidence} confidence)
        </summary>
        <ul className="mt-1 grid gap-1 pl-4">
          {verdict.caveats.map((c) => (
            <li key={c} className="list-disc text-[var(--o-ink-2)]">
              {c}
            </li>
          ))}
        </ul>
        <p className="mt-1 text-[var(--o-ink-3)]">
          {data.pages.test.withData} of {data.pages.test.total} test pages and{" "}
          {data.pages.control.withData} of {data.pages.control.total} control
          pages have data. {data.coverage.placebos} earlier quiet stretch(es)
          used for the normal swing.
          {data.baseline
            ? ` Starting line frozen ${data.baseline.frozenOn}.`
            : ""}
        </p>
      </details>
      {metric === "conversion_rate" || metric === "engagement_rate" ? (
        <ExperimentSegments projectId={projectId} experimentId={experimentId} />
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Btn variant="secondary" onClick={() => onLedger(data.ledger)}>
          Use as the result text
        </Btn>
        <CopyButton
          value={data.ledger}
          successMessage="Copied for the ledger"
          label="Copy for the ledger"
        />
      </div>
    </div>
  );
}

function VerdictCard({ verdict }: { verdict: Verdict }) {
  return (
    <div
      className="grid gap-1.5 rounded-lg border p-3"
      style={{ borderColor: TONE[verdict.tone] }}
    >
      <b className="text-[15px]" style={{ color: TONE[verdict.tone] }}>
        {verdict.headline}
      </b>
      <p>{verdict.summary}</p>
      {verdict.reasons.map((r) => (
        <p key={r} className="text-[12px] text-[var(--o-ink-2)]">
          {r}
        </p>
      ))}
      <ul className="mt-1 grid gap-1 pl-4">
        {verdict.actions.map((a) => (
          <li key={a} className="list-disc">
            {a}
          </li>
        ))}
      </ul>
      {verdict.money ? (
        <p className="text-[12px]">
          Worth about <strong>{fmtMoney(verdict.money.perMonth)}</strong> a
          month at this traffic (range {fmtMoney(verdict.money.low)} to{" "}
          {fmtMoney(verdict.money.high)}).
        </p>
      ) : null}
    </div>
  );
}

function Evidence({
  primary,
  windows,
  metricLabel,
}: {
  primary: Effect;
  windows: {
    before: { start: string; end: string };
    after: { start: string; end: string };
    afterDays: number;
    complete: boolean;
  };
  metricLabel: string;
}) {
  const row = (label: string, group: Effect["test"] | null) =>
    group ? (
      <tr>
        <td className="py-1 pr-3">{label}</td>
        <td className="py-1 pr-3">
          {windowValue(primary.metric, group.before)}
        </td>
        <td className="py-1">{windowValue(primary.metric, group.after)}</td>
      </tr>
    ) : null;
  return (
    <div className="grid gap-1">
      <p className="o-hint">
        {metricLabel}. Before: {windows.before.start} to {windows.before.end}.
        After: {windows.after.start} to {windows.after.end} ({windows.afterDays}{" "}
        days{windows.complete ? "" : ", still running"}).
      </p>
      <table className="w-full text-[12px]">
        <thead className="text-left text-[var(--o-ink-2)]">
          <tr>
            <th className="pr-3">Group</th>
            <th className="pr-3">Before</th>
            <th>After</th>
          </tr>
        </thead>
        <tbody>
          {row("Test pages", primary.test)}
          {row("Control pages", primary.control)}
        </tbody>
      </table>
      <p>
        {primary.hasControl ? "Test against control" : "Before to after"}:{" "}
        <strong>{effectText(primary)}</strong>
        {primary.testChange && primary.controlChange ? (
          <span className="text-[var(--o-ink-2)]">
            {" "}
            (test moved {effectLift(primary.testChange.lift)}, control moved{" "}
            {effectLift(primary.controlChange.lift)})
          </span>
        ) : null}
      </p>
    </div>
  );
}

const effectLift = (value: number) =>
  `${value > 0 ? "+" : ""}${(value * 100).toFixed(1)}%`;

function NormalAndPower({
  primary,
  verdict,
}: {
  primary: Effect;
  verdict: Verdict;
}) {
  const swing = normalSwing(primary);
  const power = verdict.power;
  if (!swing && !power) return null;
  return (
    <ul className="grid gap-1 pl-4 text-[12px] text-[var(--o-ink-2)]">
      {swing ? (
        <li className="list-disc">
          With no change, these pages swung by up to {swing} between same-length
          stretches. A result has to beat that to count.
        </li>
      ) : null}
      {power ? (
        <li className="list-disc">
          Visits seen {fmtCount(power.sessionsSeen)} of about{" "}
          {fmtCount(power.sessionsNeeded)} needed to see your target
          {power.smallestDetectablePct !== null
            ? `; the smallest change visible so far is about ${power.smallestDetectablePct.toFixed(0)}%`
            : ""}
          {power.daysMore !== null && power.daysMore > 0
            ? `; about ${power.daysMore} more days at this pace`
            : ""}
          .
        </li>
      ) : null}
    </ul>
  );
}

function Guardrails({ guardrails }: { guardrails: Effect[] }) {
  const [open, setOpen] = useState(true);
  return (
    <div className="grid gap-1">
      <button
        type="button"
        className="w-fit text-left text-[12px] text-[var(--o-ink-2)] underline"
        onClick={() => setOpen((v) => !v)}
      >
        {open ? "Hide" : "Show"} what else moved (should not get worse)
      </button>
      {open ? (
        <table className="w-full text-[12px]">
          <tbody>
            {guardrails.map((g) => (
              <tr key={g.metric}>
                <td className="py-1 pr-3">{GUARDRAIL_NAMES[g.metric]}</td>
                <td className="py-1">{effectText(g)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </div>
  );
}
