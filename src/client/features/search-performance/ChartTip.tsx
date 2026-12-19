import { createPortal } from "react-dom";
import { cssVars } from "@/client/components/optic";
import { formatDay } from "./chartMath";
import type { ChartKey, Metric } from "./metrics";

export type Day = { date: string } & Partial<Record<ChartKey, number | null>>;

/** Something that happened on a day, drawn as a marker on the chart: a page
 *  edit, a site-wide change. */
export type ChartNote = { date: string; label: string; scope: "page" | "site" };

/**
 * The chart's glass tooltip: the day, and each shown metric for it, with the
 * matching day of the previous period beside it when comparing.
 */
export function ChartTip({
  at,
  day,
  prevDay,
  metrics,
  compare,
  notes = [],
}: {
  at: { x: number; y: number } | null;
  day: Day | undefined;
  prevDay: Day | undefined;
  metrics: Metric<ChartKey>[];
  compare: boolean;
  notes?: ChartNote[];
}) {
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      className="o-tip o-lens o-thick o-cast o-area-search-performance sp-tip"
      data-glass="tip"
      data-on={day && at ? "" : undefined}
      aria-hidden
      style={at ? { transform: `translate(${at.x}px, ${at.y}px)` } : undefined}
    >
      {day ? (
        <>
          {compare ? (
            <div className="sp-tip-row sp-tip-head">
              <span />
              <span />
              <span>{formatDay(day.date)}</span>
              <span>{prevDay ? formatDay(prevDay.date) : ""}</span>
            </div>
          ) : (
            <div className="sp-tip-date">{formatDay(day.date, true)}</div>
          )}
          {metrics.map((metric) => {
            const value = day[metric.key];
            const prevValue = prevDay?.[metric.key];
            return (
              <div
                key={metric.key}
                className="sp-tip-row"
                style={cssVars({ "--c": metric.color })}
              >
                <i className="o-dot" />
                <span className="sp-tip-k">{metric.short}</span>
                <b>{value == null ? "–" : metric.format(value)}</b>
                {compare ? (
                  <span className="sp-tip-prev">
                    {prevValue == null ? "–" : metric.format(prevValue)}
                  </span>
                ) : null}
              </div>
            );
          })}
          {notes.map((note, index) => (
            <div key={`${note.date}-${index}`} className="sp-tip-note">
              <i className="sp-note-mark" data-scope={note.scope} />
              <span>{note.label}</span>
            </div>
          ))}
        </>
      ) : null}
    </div>,
    document.body,
  );
}
