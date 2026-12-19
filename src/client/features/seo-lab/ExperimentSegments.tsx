import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Btn } from "@/client/components/optic";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { fmtCount, fmtLift } from "./readoutFormat";
import { segmentsQuery } from "./seoLabQueries";

// The test pages' visits split by device and channel, before and after. A lift
// that lives in one segment, or a mix that shifted toward cheaper-to-convert
// visitors, is the usual hidden reason a result is not what it looks like.

export function ExperimentSegments({
  projectId,
  experimentId,
}: {
  projectId: string;
  experimentId: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="grid gap-2">
      <div>
        <Btn variant="secondary" onClick={() => setOpen((v) => !v)}>
          {open
            ? "Hide the device and channel split"
            : "Split by device and channel"}
        </Btn>
      </div>
      {open ? <Body projectId={projectId} experimentId={experimentId} /> : null}
    </div>
  );
}

type Segment = {
  name: string;
  before: { sessions: number; engaged: number; keyEvents: number };
  after: { sessions: number; engaged: number; keyEvents: number };
  conversionLift: number | null;
  conversionLow: number | null;
  conversionHigh: number | null;
};

function Table({ title, rows }: { title: string; rows: Segment[] }) {
  if (rows.length === 0) return null;
  const total = rows.reduce((sum, r) => sum + r.after.sessions, 0);
  const totalBefore = rows.reduce((sum, r) => sum + r.before.sessions, 0);
  return (
    <table className="w-full text-[12px]">
      <thead className="text-left text-[var(--o-ink-2)]">
        <tr>
          <th className="pr-3">{title}</th>
          <th className="pr-3">Share of visits (before to after)</th>
          <th className="pr-3">Key events per 100 visits</th>
          <th>Change</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.name}>
            <td className="py-1 pr-3">{r.name}</td>
            <td className="py-1 pr-3">
              {totalBefore > 0
                ? `${Math.round((r.before.sessions / totalBefore) * 100)}%`
                : "-"}{" "}
              to{" "}
              {total > 0
                ? `${Math.round((r.after.sessions / total) * 100)}%`
                : "-"}{" "}
              ({fmtCount(r.after.sessions)} visits)
            </td>
            <td className="py-1 pr-3">
              {r.before.sessions > 0
                ? ((r.before.keyEvents / r.before.sessions) * 100).toFixed(2)
                : "-"}{" "}
              to{" "}
              {r.after.sessions > 0
                ? ((r.after.keyEvents / r.after.sessions) * 100).toFixed(2)
                : "-"}
            </td>
            <td className="py-1">
              {r.conversionLift === null
                ? "too few visits"
                : `${fmtLift(r.conversionLift)} (${fmtLift(r.conversionLow)} to ${fmtLift(r.conversionHigh)})`}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Body({
  projectId,
  experimentId,
}: {
  projectId: string;
  experimentId: string;
}) {
  const query = useQuery(segmentsQuery(projectId, experimentId));
  if (query.isPending) return <p className="o-hint">Reading Analytics...</p>;
  if (query.isError) {
    return <p className="o-hint">{getStandardErrorMessage(query.error)}</p>;
  }
  const data = query.data;
  if (!data.ready) return <p className="o-hint">{data.reason}</p>;
  return (
    <div className="grid gap-3">
      <p className="o-hint">
        Test pages only, no control. Read a segment as a clue, not a verdict.
      </p>
      <Table title="Device" rows={data.devices} />
      <Table title="Channel" rows={data.channels} />
    </div>
  );
}
