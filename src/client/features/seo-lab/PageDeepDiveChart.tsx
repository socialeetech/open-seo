import { useMemo, useState } from "react";
import {
  fmtCompact,
  fmtInt,
  Panel,
  PanelHead,
  Seg,
} from "@/client/components/optic";
import type {
  ChartNote,
  Day,
} from "@/client/features/search-performance/ChartTip";
import { formatCount } from "@/client/features/search-performance/format";
import { PerformanceChart } from "@/client/features/search-performance/PerformanceChart";
import {
  METRICS,
  type ChartKey,
  type Metric,
} from "@/client/features/search-performance/metrics";
import {
  changeEffects,
  type DayPoint,
  type PageChange,
} from "@/shared/page-deep-dive/analysis";

const CATALOG: Metric<ChartKey>[] = [
  ...METRICS.filter((m) => m.key === "clicks" || m.key === "impressions"),
  {
    key: "views",
    label: "Page views",
    short: "Page views",
    noun: "page views",
    color: "var(--sp-ctr)",
    format: formatCount,
    axis: (value) => fmtCompact(value),
  },
  {
    key: "landings",
    label: "Visits that start here",
    short: "Landing visits",
    noun: "landing visits",
    color: "var(--sp-position)",
    format: formatCount,
    axis: (value) => fmtCompact(value),
  },
];

const VIEWS = {
  search: ["clicks", "impressions"],
  visits: ["views", "landings"],
  both: ["clicks", "views"],
} satisfies Record<string, ChartKey[]>;

type ViewKey = keyof typeof VIEWS;

const change = (before: number, after: number) =>
  before === 0
    ? after === 0
      ? "no change"
      : "new"
    : `${after >= before ? "+" : ""}${Math.round(((after - before) / before) * 100)}%`;

/** Daily lines for the page, with every logged change drawn on the day it was
 *  made, and what the lines did in the two weeks either side of each one. */
export function PageDeepDiveChart({
  days,
  notes,
  loading,
}: {
  days: DayPoint[];
  notes: PageChange[];
  loading: boolean;
}) {
  const [view, setView] = useState<ViewKey>("both");
  const chartNotes: ChartNote[] = notes;
  const effects = useMemo(() => changeEffects(days, notes), [days, notes]);
  const trend: Day[] = days;
  return (
    <Panel labelledBy="deep-chart">
      <PanelHead
        id="deep-chart"
        title="Daily trend with your changes marked"
        actions={
          <Seg
            label="Lines to show"
            size="sm"
            value={view}
            onChange={setView}
            options={[
              { value: "both", label: "Clicks and views" },
              { value: "search", label: "Search" },
              { value: "visits", label: "Visits" },
            ]}
          />
        }
      />
      {days.length === 0 ? (
        <p className="o-hint">
          {loading
            ? "Reading Search Console and Analytics…"
            : "No daily data for this page yet."}
        </p>
      ) : (
        <div className="o-area-search-performance">
          <PerformanceChart
            trend={trend}
            prevTrend={[]}
            metrics={VIEWS[view]}
            compare={false}
            catalog={CATALOG}
            notes={chartNotes}
            label="Daily clicks and visits for this page"
            height={240}
          />
        </div>
      )}
      <p className="o-hint">
        {notes.length > 0
          ? "Each diamond is a change logged for this page (orange) or for the whole site (grey). Hover the day to read it. Search Console runs 2 to 3 days behind."
          : "Changes logged for this page will appear here as diamonds on the day they were made."}
      </p>
      {effects.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-[13px]">
            <thead className="text-left text-[12px] text-[var(--o-ink-2)]">
              <tr>
                <th className="py-2 pr-3 font-medium">Change</th>
                <th className="py-2 pr-3 font-medium">Date</th>
                <th className="py-2 pr-3 text-right font-medium">
                  Clicks, 14 days before and after
                </th>
                <th className="py-2 text-right font-medium">
                  Impressions, before and after
                </th>
              </tr>
            </thead>
            <tbody>
              {effects.map((e) => (
                <tr key={`${e.date}-${e.label}`} className="align-top">
                  <td className="py-1.5 pr-3">{e.label}</td>
                  <td className="py-1.5 pr-3 whitespace-nowrap">{e.date}</td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">
                    {`${fmtInt(e.clicksBefore)} to ${fmtInt(e.clicksAfter)} (${change(e.clicksBefore, e.clicksAfter)})`}
                  </td>
                  <td className="py-1.5 text-right tabular-nums">
                    {`${fmtInt(e.impressionsBefore)} to ${fmtInt(e.impressionsAfter)} (${change(e.impressionsBefore, e.impressionsAfter)})`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="o-hint">
            This shows what the lines did, not why. Season, other edits and
            Google updates move them too, so treat a change as a lead to check,
            not a verdict.
          </p>
        </div>
      ) : null}
    </Panel>
  );
}
