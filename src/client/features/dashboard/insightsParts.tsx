import { ArrowDownIcon, ArrowUpIcon } from "@phosphor-icons/react";
import { cn } from "cn";
import { formatCount } from "@/client/features/search-performance/SearchPerformanceColumns";
import {
  scoreOf,
  sparkValues,
  type MonthlyRow,
  type Score,
} from "@/shared/dashboard/monthly";

/* Small pieces the insight panels share: month names, number formats, the
   good-or-bad change chip and a four-point trend line. */

export const monthName = (month: string) =>
  new Date(`${month}T00:00:00.000Z`).toLocaleDateString("en-IN", {
    month: "short",
    timeZone: "UTC",
  });

export function figure(row: Pick<MonthlyRow, "unit">, value: number): string {
  return row.unit === "position" ? value.toFixed(1) : formatCount(value);
}

/** "+12%" or "-0.4 pos", coloured by whether the move helps the site. */
export function ChangeChip({
  row,
  score = scoreOf(row),
}: {
  row: MonthlyRow;
  score?: Score;
}) {
  if (score.change === null || score.direction === "none") {
    return <span className="o-di-chip o-flat">No earlier month</span>;
  }
  if (score.direction === "flat") {
    return <span className="o-di-chip o-flat">Steady</span>;
  }
  const Icon = score.direction === "up" ? ArrowUpIcon : ArrowDownIcon;
  const unit = row.unit === "position" ? " pos" : "%";
  return (
    <span
      className={cn("o-di-chip", score.good ? "o-up" : "o-down")}
      title="Against last month. A month still running is judged on its pace."
    >
      <Icon aria-hidden />
      <span className="o-sr">{score.good ? "Better by " : "Worse by "}</span>
      {Math.abs(score.change)}
      {unit}
    </span>
  );
}

export function Spark({ row }: { row: MonthlyRow }) {
  const values = sparkValues(row);
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const points = values
    .map((v, i) => {
      const x = values.length === 1 ? 20 : (i / (values.length - 1)) * 40;
      const y = 14 - ((v - min) / span) * 12;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg
      className="o-di-spark"
      viewBox="0 0 40 16"
      role="img"
      aria-label={`Trend over ${values.length} months`}
      preserveAspectRatio="none"
    >
      <polyline
        points={points}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/** A section heading with a short hint, anchored so the nav can jump to it. */
export function SectionHead({
  id,
  title,
  hint,
}: {
  id: string;
  title: string;
  hint?: string;
}) {
  return (
    <div className="o-di-section" id={id}>
      <h2>{title}</h2>
      {hint ? <p>{hint}</p> : null}
    </div>
  );
}
