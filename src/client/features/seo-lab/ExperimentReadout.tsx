import { useQuery } from "@tanstack/react-query";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import type { ExperimentMetric } from "@/types/schemas/seoLab";
import { readoutQuery } from "./seoLabQueries";

const pct = (value: number | null) =>
  value === null ? "n/a" : `${value > 0 ? "+" : ""}${value.toFixed(1)}%`;
const pos = (value: number | null) =>
  value === null ? "n/a" : `${value > 0 ? "+" : ""}${value.toFixed(1)}`;
const fmtPos = (value: number | null) =>
  value === null ? "n/a" : value.toFixed(1);

export function Readout({
  projectId,
  experimentId,
  metric,
}: {
  projectId: string;
  experimentId: string;
  metric: ExperimentMetric;
}) {
  const query = useQuery(readoutQuery(projectId, experimentId));
  if (query.isPending)
    return <p className="o-hint">Reading Search Console...</p>;
  if (query.isError) {
    return <p className="o-hint">{getStandardErrorMessage(query.error)}</p>;
  }
  const data = query.data;
  if (!data.ready) {
    return (
      <p className="o-hint">
        No final Search Console data after the start date yet. Search Console
        runs about three days behind.
      </p>
    );
  }
  const row = (label: string, g: typeof data.test | null) =>
    g ? (
      <tr>
        <td className="py-1 pr-3">{label}</td>
        <td className="py-1 pr-3">
          {g.pre.pages}/{g.post.pages}
        </td>
        <td className="py-1 pr-3">
          {g.pre.clicks} to {g.post.clicks} ({pct(g.clicksPct)})
        </td>
        <td className="py-1 pr-3">
          {g.pre.impressions} to {g.post.impressions} ({pct(g.impressionsPct)})
        </td>
        <td className="py-1">
          {fmtPos(g.pre.position)} to {fmtPos(g.post.position)} (
          {pos(g.positionDelta)})
        </td>
      </tr>
    ) : null;
  return (
    <div className="grid gap-2">
      <p className="o-hint">
        After: {data.windows.post.startDate} to {data.windows.post.endDate} (
        {data.windows.postDays} days
        {data.complete ? "" : ", still running"}). Before: the{" "}
        {data.windows.postDays} days ending {data.windows.pre.endDate}.
      </p>
      <table className="w-full text-[12px]">
        <thead className="text-left text-[var(--o-ink-2)]">
          <tr>
            <th className="pr-3">Group</th>
            <th className="pr-3">Pages seen (before/after)</th>
            <th className="pr-3">Clicks</th>
            <th className="pr-3">Impressions</th>
            <th>Position (lower is better)</th>
          </tr>
        </thead>
        <tbody>
          {row("Test", data.test)}
          {row("Control", data.control)}
        </tbody>
      </table>
      <p>
        Test minus control on {metric}:{" "}
        <strong>
          {data.testMinusControl === null
            ? "n/a (needs control pages with data)"
            : metric === "position"
              ? `${pos(data.testMinusControl)} positions`
              : `${pct(data.testMinusControl)} points`}
        </strong>
      </p>
      {data.overlappingChanges.length > 0 ? (
        <p className="text-[var(--o-ink-2)]">
          Other changes logged in this span, which can cloud the result:{" "}
          {data.overlappingChanges
            .map((c) => `${c.changeDate} ${c.summary}`)
            .join("; ")}
        </p>
      ) : null}
    </div>
  );
}
