import { Link } from "@tanstack/react-router";
import { DashPanel } from "./parts";
import { MonthTable } from "./MonthTable";
import { useMonthly } from "./useMonthly";

/**
 * Every number the tool can read, one row each, four months side by side.
 * Properties and sources that measure the same thing are added up here; the
 * detail page splits them back out.
 */
export function MonthOnMonthPanel({ projectId }: { projectId: string }) {
  const { rows, loading, failed, propertiesRead, propertiesTotal } =
    useMonthly(projectId);
  return (
    <DashPanel
      id="month-on-month"
      wide
      title="Month on month"
      meta={
        propertiesTotal > 1
          ? `${propertiesRead} of ${propertiesTotal} search properties, added up`
          : "Last four months"
      }
      action={
        <Link
          to="/p/$projectId/month-on-month"
          params={{ projectId }}
          className="o-mom-more"
        >
          View detail
        </Link>
      }
    >
      <div className="o-di-body">
        {failed ? (
          <p className="o-dash-props-msg">
            Couldn't load the monthly numbers. Try again in a minute.
          </p>
        ) : loading && rows.length === 0 ? (
          <p className="o-dash-props-msg">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="o-dash-props-msg">
            Connect Search Console or Google Analytics to see monthly growth.
          </p>
        ) : (
          <MonthTable rows={rows} projectId={projectId} />
        )}
        {loading && rows.length > 0 ? (
          <p className="o-dash-props-msg">Some sources are still loading.</p>
        ) : null}
      </div>
    </DashPanel>
  );
}
