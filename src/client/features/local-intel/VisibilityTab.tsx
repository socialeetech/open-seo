import { useState } from "react";
import { Panel, PanelHead } from "@/client/components/optic";
import type { IntelData } from "@/shared/local-intel/types";
import type { LocalAnalysis } from "./useLocalIntel";
import { Change, MiniGrid, pct, scoreTone, Stat } from "./parts";

const W = 640;
const H = 150;
const PAD = 28;

function TrendChart({ trend }: { trend: LocalAnalysis["trend"] }) {
  if (trend.length < 2)
    return (
      <p className="o-hint">
        The trend shows once there are two checks. Run another check after
        you've made changes to see the line move.
      </p>
    );
  const step = (W - PAD * 2) / (trend.length - 1);
  const point = (score: number, i: number) =>
    `${(PAD + i * step).toFixed(1)},${(H - PAD - (score / 100) * (H - PAD * 2)).toFixed(1)}`;
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full max-w-[640px]"
      role="img"
      aria-label="Visibility score at each check"
    >
      <line
        x1={PAD}
        y1={H - PAD}
        x2={W - PAD}
        y2={H - PAD}
        stroke="var(--o-line)"
      />
      <polyline
        points={trend.map((t, i) => point(t.score, i)).join(" ")}
        fill="none"
        stroke="#2563eb"
        strokeWidth="2"
      />
      {trend.map((t, i) => (
        <circle
          key={t.checkId}
          cx={PAD + i * step}
          cy={H - PAD - (t.score / 100) * (H - PAD * 2)}
          r="3"
          fill="#2563eb"
        >
          <title>{`${t.at.slice(0, 10)}: ${t.score}`}</title>
        </circle>
      ))}
      <text x={PAD} y={H - 8} fontSize="10" fill="var(--o-ink-2)">
        {trend[0]?.at.slice(0, 10)}
      </text>
      <text
        x={W - PAD}
        y={H - 8}
        fontSize="10"
        textAnchor="end"
        fill="var(--o-ink-2)"
      >
        {trend.at(-1)?.at.slice(0, 10)}
      </text>
      <text x={PAD} y={14} fontSize="11" fill="#2563eb">
        Visibility score (0-100)
      </text>
    </svg>
  );
}

const COMPASS: Array<Array<string | null>> = [
  ["NW", "N", "NE"],
  ["W", null, "E"],
  ["SW", "S", "SE"],
];

function Compass({
  sectors,
  center,
}: {
  sectors: Array<{ sector: string; score: number }>;
  center: number | null;
}) {
  const by = new Map(sectors.map((s) => [s.sector, s.score]));
  return (
    <div
      className="inline-grid grid-cols-3 gap-1"
      role="img"
      aria-label="Visibility by direction from the business"
    >
      {COMPASS.flat().map((cell, i) => {
        if (cell === null)
          return (
            <div
              key={i}
              className="flex h-14 w-16 flex-col items-center justify-center rounded border border-[var(--o-line)] text-[11px]"
            >
              <span className="text-[var(--o-ink-3)]">Centre</span>
              <span className="text-[14px] font-medium">{center ?? "-"}</span>
            </div>
          );
        const score = by.get(cell);
        return (
          <div
            key={cell}
            className="flex h-14 w-16 flex-col items-center justify-center rounded bg-[var(--o-surface-2,#f4f4f5)] text-[11px]"
          >
            <span className="text-[var(--o-ink-3)]">{cell}</span>
            <span
              className={`text-[14px] font-medium ${score === undefined ? "" : scoreTone(score)}`}
            >
              {score ?? "-"}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function avg(values: number[]) {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
}

export function VisibilityTab({
  intel,
  analysis,
}: {
  intel: IntelData;
  analysis: LocalAnalysis;
}) {
  const { diagnoses, trend } = analysis;
  const [picked, setPicked] = useState<string | null>(null);
  const current =
    diagnoses.find((d) => d.keyword === picked) ?? diagnoses[0] ?? null;
  const scan = current
    ? intel.scans.find((s) => s.id === current.scanId)
    : null;
  if (diagnoses.length === 0)
    return (
      <p className="o-hint">
        No finished scan yet. Run a check from the Local SEO page, then come
        back.
      </p>
    );
  const score = Math.round(avg(diagnoses.map((d) => d.metrics.score)));
  return (
    <div className="grid gap-4">
      <dl className="o-metrics">
        <Stat
          label="Visibility score"
          value={<span className={scoreTone(score)}>{score}</span>}
          hint="0-100. Each map point earns more the nearer the top you rank, averaged over every point and keyword."
        />
        <Stat
          label="Seen on"
          value={pct(avg(diagnoses.map((d) => d.metrics.coverage)))}
          hint="Share of map points where the business shows up at all"
        />
        <Stat
          label="In the top 3 on"
          value={pct(avg(diagnoses.map((d) => d.metrics.top3Share)))}
          hint="Share of map points where it's in the top 3, the spots that get most of the clicks"
        />
        <Stat
          label="Average rank"
          value={avg(diagnoses.map((d) => d.metrics.avgRankAll)).toFixed(1)}
          hint="Counting a miss as 21, so a miss always costs"
        />
      </dl>

      <Panel>
        <PanelHead title="Score at each check" />
        <TrendChart trend={trend} />
      </Panel>

      <Panel>
        <PanelHead title="By keyword" />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-[13px]">
            <thead>
              <tr className="border-b border-[var(--o-line)] text-left text-[12px] text-[var(--o-ink-2)]">
                <th className="py-1.5 pr-3 font-medium">Keyword</th>
                <th className="pr-3 font-medium">Score</th>
                <th className="pr-3 font-medium">Seen on</th>
                <th className="pr-3 font-medium">Top 3 on</th>
                <th className="pr-3 font-medium">Avg rank</th>
                <th className="pr-3 font-medium">At centre</th>
                <th className="pr-3 font-medium">Since last</th>
              </tr>
            </thead>
            <tbody>
              {diagnoses.map((d) => (
                <tr
                  key={d.keyword}
                  className={`cursor-pointer border-b border-[var(--o-line)] ${d.keyword === current?.keyword ? "bg-[var(--o-surface-2,#f4f4f5)]" : ""}`}
                  onClick={() => setPicked(d.keyword)}
                >
                  <td className="py-1.5 pr-3 font-medium">{d.keyword}</td>
                  <td
                    className={`pr-3 tabular-nums ${scoreTone(d.metrics.score)}`}
                  >
                    {d.metrics.score}
                  </td>
                  <td className="pr-3 tabular-nums">
                    {pct(d.metrics.coverage)}
                  </td>
                  <td className="pr-3 tabular-nums">
                    {pct(d.metrics.top3Share)}
                  </td>
                  <td className="pr-3 tabular-nums">
                    {d.metrics.avgRankAll.toFixed(1)}
                  </td>
                  <td className="pr-3 tabular-nums">
                    {d.metrics.centerRank ?? "-"}
                  </td>
                  <td className="pr-3">
                    <Change value={d.change} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="o-hint mt-2">Click a keyword to see its map.</p>
      </Panel>

      {current && scan ? (
        <Panel>
          <PanelHead title={`"${current.keyword}" across the map`} />
          <div className="flex flex-wrap items-start gap-8">
            <MiniGrid points={scan.points} size={intel.tracker.gridSize} />
            <div className="grid gap-3 text-[13px]">
              <Compass
                sectors={current.metrics.sectors}
                center={current.metrics.centerRank}
              />
              <ul className="text-[12px] text-[var(--o-ink-2)]">
                {current.metrics.rings.map((r) => (
                  <li key={r.ring}>
                    {r.ring === 0 ? "Centre" : `Ring ${r.ring}`}: score{" "}
                    {r.score}, top 3 on {r.top3} of {r.done}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <p className="o-hint mt-2">
            Green is the top 3, amber 4-10, orange 11-20, red isn't found. North
            is at the top.
          </p>
        </Panel>
      ) : null}
    </div>
  );
}
