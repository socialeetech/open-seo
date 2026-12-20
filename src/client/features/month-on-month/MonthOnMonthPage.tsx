import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  PageFrame,
  PageHead,
  Panel,
  PanelHead,
  Seg,
} from "@/client/components/optic";
import { MonthTable } from "@/client/features/dashboard/MonthTable";
import { useMonthly } from "@/client/features/dashboard/useMonthly";
import type { MonthsBack } from "@/client/features/dashboard/insightsQueries";
import { MomBreakdown } from "./MomBreakdown";
import { MomChart } from "./MomChart";

const RANGES: { value: MonthsBack; label: string }[] = [
  { value: 4, label: "4 months" },
  { value: 6, label: "6 months" },
  { value: 12, label: "12 months" },
];

/**
 * Month on month in full: every number added up across properties and
 * sources, a chart of any one of them, and the split behind each total.
 */
export function MonthOnMonthPage({ projectId }: { projectId: string }) {
  const [range, setRange] = useState<MonthsBack>(4);
  const [family, setFamily] = useState("search-clicks");
  const { rows, loading, failed, propertiesRead, propertiesTotal } = useMonthly(
    projectId,
    range,
  );
  const chosen = rows.find((r) => r.family === family) ?? rows[0];

  return (
    <PageFrame
      head={
        <PageHead
          title="Month on month"
          description="Every number added up across all your properties and sources, with a chart and the split behind each total. The dashboard shows the same table for the last four months."
        />
      }
    >
      <div className="grid gap-4">
        <p className="o-hint">
          <Link to="/p/$projectId" params={{ projectId }} className="underline">
            Back to the dashboard
          </Link>
          {propertiesTotal > 1
            ? ` - ${propertiesRead} of ${propertiesTotal} search properties read`
            : null}
        </p>
        <Panel>
          <PanelHead
            title="All numbers, added up"
            actions={
              <Seg
                size="sm"
                label="Range"
                value={range}
                onChange={setRange}
                options={RANGES}
              />
            }
          />
          {failed ? (
            <p className="o-hint">
              Couldn't load the monthly numbers. Try again in a minute.
            </p>
          ) : loading && rows.length === 0 ? (
            <p className="o-hint">Loading...</p>
          ) : rows.length === 0 ? (
            <p className="o-hint">
              Connect Search Console or Google Analytics to see monthly growth.
            </p>
          ) : (
            <MonthTable
              rows={rows}
              projectId={projectId}
              picked={chosen?.family}
              onPick={setFamily}
            />
          )}
        </Panel>
        {chosen ? (
          <Panel>
            <PanelHead title={`Chart: ${chosen.label}`} />
            <p className="o-hint">
              Pick another row in the table above to chart it.
            </p>
            <MomChart row={chosen} />
          </Panel>
        ) : null}
        {rows.length > 0 ? (
          <Panel>
            <PanelHead title="Split by property and source" />
            <MomBreakdown rows={rows} />
          </Panel>
        ) : null}
      </div>
    </PageFrame>
  );
}
