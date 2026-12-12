type Snapshot = {
  day: string;
  open: number;
  doing: number;
  done: number;
  potentialClicks: number;
  gscClicks: number | null;
  gscImpressions: number | null;
  gscPosition: number | null;
};

const W = 640;
const H = 160;
const PAD = 28;

function path(values: number[], max: number) {
  const step = values.length > 1 ? (W - PAD * 2) / (values.length - 1) : 0;
  return values
    .map((v, i) => {
      const x = PAD + i * step;
      const y = H - PAD - (max > 0 ? (v / max) * (H - PAD * 2) : 0);
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

function Chart({ snapshots }: { snapshots: Snapshot[] }) {
  const left = snapshots.map((s) => s.open + s.doing);
  const done = snapshots.map((s) => s.done);
  const max = Math.max(1, ...left, ...done);
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full max-w-[640px]"
      role="img"
      aria-label="Tasks still to do and tasks done, by day"
    >
      <line
        x1={PAD}
        y1={H - PAD}
        x2={W - PAD}
        y2={H - PAD}
        stroke="var(--o-line)"
      />
      <path d={path(left, max)} fill="none" stroke="#dc2626" strokeWidth="2" />
      <path d={path(done, max)} fill="none" stroke="#15803d" strokeWidth="2" />
      <text x={PAD} y={14} fontSize="11" fill="#dc2626">
        To do
      </text>
      <text x={PAD + 48} y={14} fontSize="11" fill="#15803d">
        Done
      </text>
      <text x={PAD} y={H - 8} fontSize="10" fill="var(--o-ink-2)">
        {snapshots[0]?.day}
      </text>
      <text
        x={W - PAD}
        y={H - 8}
        fontSize="10"
        textAnchor="end"
        fill="var(--o-ink-2)"
      >
        {snapshots.at(-1)?.day}
      </text>
    </svg>
  );
}

/** The worklist over time next to what Search Console showed on the same days. */
export function TaskProgress({ snapshots }: { snapshots: Snapshot[] }) {
  if (snapshots.length === 0) {
    return (
      <p className="o-hint">
        Nothing to chart yet. A snapshot is saved the first time you open this
        page each day, so the lines fill in as you come back.
      </p>
    );
  }
  const recent = snapshots.slice(-14);
  recent.reverse();
  return (
    <div className="grid gap-4">
      {snapshots.length > 1 ? (
        <Chart snapshots={snapshots} />
      ) : (
        <p className="o-hint">
          One snapshot so far. The chart appears from the second day.
        </p>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="text-left text-[var(--o-ink-2)]">
              <th className="py-1 pr-3 font-medium">Day</th>
              <th className="py-1 pr-3 font-medium">To do</th>
              <th className="py-1 pr-3 font-medium">Done</th>
              <th className="py-1 pr-3 font-medium">Click upside</th>
              <th className="py-1 pr-3 font-medium">Clicks (28 days)</th>
              <th className="py-1 pr-3 font-medium">Views (28 days)</th>
              <th className="py-1 font-medium">Avg spot</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--o-line)] tabular-nums">
            {recent.map((s) => (
              <tr key={s.day}>
                <td className="py-1 pr-3">{s.day}</td>
                <td className="py-1 pr-3">{s.open + s.doing}</td>
                <td className="py-1 pr-3">{s.done}</td>
                <td className="py-1 pr-3">
                  {s.potentialClicks
                    ? `~${s.potentialClicks.toLocaleString()}`
                    : "-"}
                </td>
                <td className="py-1 pr-3">
                  {s.gscClicks?.toLocaleString() ?? "-"}
                </td>
                <td className="py-1 pr-3">
                  {s.gscImpressions?.toLocaleString() ?? "-"}
                </td>
                <td className="py-1">{s.gscPosition ?? "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="o-hint">
        The two search columns are rolling 28-day totals as they stood that day,
        so they move slowly. Compare weeks, not days, and check the date of any
        Google update before crediting a change to the work.
      </p>
    </div>
  );
}
