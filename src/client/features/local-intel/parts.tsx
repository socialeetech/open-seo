import type { ReactNode } from "react";
import type { Verdict } from "@/shared/local-intel/diagnose";

// Small pieces the Local Intelligence tabs share.

export function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
}) {
  return (
    <div className="o-metric" title={hint}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

export const pct = (share: number) => `${Math.round(share * 100)}%`;

export function Change({ value }: { value: number | null }) {
  if (value === null || value === 0)
    return <span className="text-[var(--o-ink-3)]">-</span>;
  return (
    <span
      className={`tabular-nums ${value > 0 ? "text-[#15803d]" : "text-[#dc2626]"}`}
    >
      {value > 0 ? `+${value}` : value}
    </span>
  );
}

/** Colour for a 0-100 visibility score. */
export function scoreTone(score: number): string {
  if (score >= 60) return "text-[#15803d]";
  if (score >= 30) return "text-[#b45309]";
  return "text-[#dc2626]";
}

export const VERDICT_LABEL: Record<Verdict, string> = {
  relevance: "Relevance",
  prominence: "Prominence",
  distance: "Distance",
  healthy: "Healthy",
  nodata: "No data",
};

export const VERDICT_HELP: Record<Verdict, string> = {
  relevance: "Google isn't matching the listing to this search, even nearby.",
  prominence: "Rivals are better known: more reviews or a higher rating.",
  distance: "Strong close by, fading further out.",
  healthy: "Holding the top spots across the map.",
  nodata: "No finished scan yet.",
};

export function VerdictChip({ verdict }: { verdict: Verdict }) {
  return (
    <span className="o-chip" title={VERDICT_HELP[verdict]}>
      {VERDICT_LABEL[verdict]}
    </span>
  );
}

const CELL_TONE = (rank: number | null) => {
  if (rank === null) return "bg-[#fee2e2] text-[#991b1b]";
  if (rank <= 3) return "bg-[#dcfce7] text-[#166534]";
  if (rank <= 10) return "bg-[#fef3c7] text-[#92400e]";
  return "bg-[#ffedd5] text-[#9a3412]";
};

/** A scan's grid, north at the top, each point showing our rank there. */
export function MiniGrid({
  points,
  size,
}: {
  points: Array<{
    row: number;
    col: number;
    rank: number | null;
    status: string;
  }>;
  size: number;
}) {
  const at = new Map(points.map((p) => [`${p.row}:${p.col}`, p]));
  return (
    <div
      className="inline-grid gap-0.5"
      style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}
      role="img"
      aria-label="Where the business ranks across the map, north at the top"
    >
      {Array.from({ length: size * size }, (_, i) => {
        const p = at.get(`${Math.floor(i / size)}:${i % size}`);
        const done = p?.status === "completed";
        return (
          <div
            key={i}
            className={`flex h-7 w-7 items-center justify-center rounded text-[11px] font-medium ${done ? CELL_TONE(p?.rank ?? null) : "bg-[var(--o-line)] text-[var(--o-ink-3)]"}`}
            title={
              done
                ? p?.rank
                  ? `Rank ${p.rank}`
                  : "Not found here"
                : "Not checked"
            }
          >
            {done ? (p?.rank ?? "-") : ""}
          </div>
        );
      })}
    </div>
  );
}
