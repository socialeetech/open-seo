import type { ChartNote, Day } from "./ChartTip";

/** Notes by the index of the day they fall on. Notes outside the chart's days
 *  are skipped. */
export function groupNotes(trend: Day[], notes: ChartNote[]) {
  const dayIndex = new Map(trend.map((d, index) => [d.date, index]));
  const marked = new Map<number, ChartNote[]>();
  for (const note of notes) {
    const at = dayIndex.get(note.date);
    if (at !== undefined) marked.set(at, [...(marked.get(at) ?? []), note]);
  }
  return marked;
}

/** A dashed line and a diamond on each day that has a note. */
export function NoteMarkers({
  marked,
  x,
  top,
  bottom,
}: {
  marked: Map<number, ChartNote[]>;
  x: (index: number) => number;
  top: number;
  bottom: number;
}) {
  return [...marked].map(([index, items]) => {
    const at = Math.round(x(index)) + 0.5;
    const scope = items.some((item) => item.scope === "page") ? "page" : "site";
    return (
      <g key={`note-${index}`} className="sp-note" data-scope={scope}>
        <line x1={at} x2={at} y1={top + 8} y2={bottom} />
        <path
          d={`M${at} ${top} l5 5 l-5 5 l-5 -5 Z`}
          className="sp-note-diamond"
        />
      </g>
    );
  });
}
