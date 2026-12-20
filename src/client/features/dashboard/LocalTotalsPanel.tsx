import { useState } from "react";
import { sort } from "remeda";
import { formatCount } from "@/client/features/search-performance/SearchPerformanceColumns";
import { percentChange } from "@/client/components/MetricsTable";
import { DashPanel, Delta, MetaParts, Stat } from "./parts";
import { useLocalTotals } from "./useLocalTotals";

const SHOWN = 10;

/** Every linked Google Business Profile added together, last 28 days. */
export function LocalTotalsPanel({ projectId }: { projectId: string }) {
  const totals = useLocalTotals(projectId);
  const [all, setAll] = useState(false);
  // No linked profiles: nothing to add up, so the card stays out of the way.
  if (!totals.isPending && !totals.isError && totals.total === 0) return null;
  const rows = sort(
    totals.profiles,
    (a, b) => (b.current?.views ?? -1) - (a.current?.views ?? -1),
  );
  const shown = all ? rows : rows.slice(0, SHOWN);
  const { combined } = totals;
  return (
    <DashPanel
      id="local-totals"
      wide
      title="All business profiles"
      meta={
        <MetaParts
          parts={[
            `${totals.total} profile${totals.total === 1 ? "" : "s"}`,
            totals.complete
              ? null
              : `reading ${totals.loaded} of ${totals.pages} pages`,
          ]}
        />
      }
    >
      {totals.isError ? (
        <p className="o-dash-props-msg">Couldn't read the business profiles.</p>
      ) : !combined ? (
        <p className="o-dash-props-msg">Loading…</p>
      ) : (
        <>
          <dl className="o-dash-stats">
            {(
              [
                ["Views on Search and Maps", "views"],
                ["Calls", "calls"],
                ["Website clicks", "websiteClicks"],
                ["Direction requests", "directions"],
              ] as const
            ).map(([label, field]) => (
              <Stat
                key={field}
                label={label}
                value={formatCount(combined.current[field])}
              >
                <Delta
                  change={percentChange(
                    combined.current[field],
                    combined.previous[field],
                  )}
                  label="vs the previous 28 days"
                />
              </Stat>
            ))}
          </dl>
          <table className="o-dash-props">
            <thead>
              <tr>
                <th>
                  Profile
                  {rows.length > SHOWN && !all
                    ? ` (top ${SHOWN} by views)`
                    : ""}
                </th>
                <th>Views</th>
                <th>Calls</th>
                <th>Website clicks</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <tr key={row.trackerId}>
                  <td>{row.title}</td>
                  <td>{row.current ? formatCount(row.current.views) : "-"}</td>
                  <td>{row.current ? formatCount(row.current.calls) : "-"}</td>
                  <td>
                    {row.current ? formatCount(row.current.websiteClicks) : "-"}
                    {row.error ? ` (${row.error})` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length > SHOWN ? (
            <button
              type="button"
              className="o-btn o-btn-quiet o-sm"
              onClick={() => setAll(!all)}
            >
              {all ? "Show the top 10" : `Show all ${rows.length}`}
            </button>
          ) : null}
        </>
      )}
    </DashPanel>
  );
}
