import type { ConsolidatedRow } from "@/shared/dashboard/consolidate";
import { figure, monthName } from "@/client/features/dashboard/insightsParts";

const COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

const W = 640;
const H = 260;
const PAD = { top: 16, right: 12, bottom: 28, left: 44 };

export const memberName = (m: { scope?: string; source: string }) =>
  m.scope ?? m.source;

function niceMax(value: number): number {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 5, 10].find((s) => s * power >= value) ?? 10;
  return step * power;
}

/**
 * One bar per month. A number that was added up from several properties or
 * sources is stacked by part; the month still running gets a dashed cap up to
 * the pace it's on.
 */
export function MomChart({ row }: { row: ConsolidatedRow }) {
  const stacked = row.members.length > 1 && row.months.length > 0;
  const parts = stacked ? row.members : [row];
  const count = row.months.length;
  const totals = row.months.map((cell) => cell.pace ?? cell.value);
  const top = niceMax(Math.max(...totals, 0));
  const inner = { w: W - PAD.left - PAD.right, h: H - PAD.top - PAD.bottom };
  const slot = inner.w / Math.max(count, 1);
  const bar = Math.min(slot * 0.62, 64);
  const y = (value: number) => PAD.top + inner.h - (value / top) * inner.h;
  const ticks = [0, 0.5, 1].map((t) => t * top);

  return (
    <div className="o-mom-chart">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${row.label} by month`}
        preserveAspectRatio="xMidYMid meet"
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(tick)}
              y2={y(tick)}
              className="o-mom-grid"
            />
            <text
              x={PAD.left - 6}
              y={y(tick) + 4}
              className="o-mom-axis"
              textAnchor="end"
            >
              {figure(row, tick)}
            </text>
          </g>
        ))}
        {row.months.map((cell, index) => {
          const x = PAD.left + slot * index + (slot - bar) / 2;
          let base = 0;
          const total = cell.value;
          return (
            <g key={cell.month}>
              {parts.map((part, i) => {
                const value = part.months[index]?.value ?? 0;
                const from = base;
                base += value;
                return value > 0 ? (
                  <rect
                    key={part.id}
                    x={x}
                    width={bar}
                    y={y(from + value)}
                    height={Math.max(y(from) - y(from + value), 0)}
                    fill={COLORS[i % COLORS.length]}
                    rx={2}
                  >
                    <title>
                      {`${memberName(part)}, ${monthName(cell.month)}: ${figure(row, value)}`}
                    </title>
                  </rect>
                ) : null;
              })}
              {cell.partial && cell.pace !== null && cell.pace > total ? (
                <rect
                  x={x}
                  width={bar}
                  y={y(cell.pace)}
                  height={Math.max(y(total) - y(cell.pace), 0)}
                  className="o-mom-pace"
                  rx={2}
                >
                  <title>{`On pace for ${figure(row, cell.pace)}`}</title>
                </rect>
              ) : null}
              <text
                x={x + bar / 2}
                y={H - 10}
                textAnchor="middle"
                className="o-mom-axis"
              >
                {monthName(cell.month)}
                {cell.partial ? " *" : ""}
              </text>
              <text
                x={x + bar / 2}
                y={y(cell.pace ?? total) - 5}
                textAnchor="middle"
                className="o-mom-val"
              >
                {cell.days === 0 ? "" : figure(row, cell.pace ?? total)}
              </text>
            </g>
          );
        })}
      </svg>
      {stacked ? (
        <ul className="o-mom-legend">
          {parts.map((part, i) => (
            <li key={part.id}>
              <span style={{ background: COLORS[i % COLORS.length] }} />
              {memberName(part)}
              <small>{part.source}</small>
            </li>
          ))}
        </ul>
      ) : null}
      {row.unit === "position" ? (
        <p className="o-mom-foot">
          Lower is better here: position 1 is the top of the results.
        </p>
      ) : null}
    </div>
  );
}
