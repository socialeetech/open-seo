export const num = (value: number | null | undefined) =>
  value === null || value === undefined ? "-" : value.toLocaleString("en-IN");

export function Change({ pct }: { pct: number | null }) {
  if (pct === null) return <span className="text-[var(--o-ink-2)]">-</span>;
  const tone =
    pct > 0
      ? "text-[#15803d]"
      : pct < 0
        ? "text-[#dc2626]"
        : "text-[var(--o-ink-2)]";
  return (
    <span className={tone}>
      {pct > 0 ? "+" : ""}
      {pct}%
    </span>
  );
}
