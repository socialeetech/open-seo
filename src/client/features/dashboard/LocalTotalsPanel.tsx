import { useQuery } from "@tanstack/react-query";
import { formatCount } from "@/client/features/search-performance/SearchPerformanceColumns";
import { percentChange } from "@/client/components/MetricsTable";
import { getLocalTotals } from "@/serverFunctions/localTotals";
import { DashPanel, Delta, Stat } from "./parts";

/** Every linked Google Business Profile added together, last 28 days. */
export function LocalTotalsPanel({ projectId }: { projectId: string }) {
  const query = useQuery({
    queryKey: ["localTotals", projectId],
    queryFn: () => getLocalTotals({ data: { projectId } }),
    staleTime: 30 * 60_000,
    retry: false,
  });
  const data = query.data;
  // No linked profiles: nothing to add up, so the card stays out of the way.
  if (data && data.profiles.length === 0) return null;
  return (
    <DashPanel id="local-totals" wide title="All business profiles">
      {query.isError ? (
        <p className="o-dash-props-msg">Couldn't read the business profiles.</p>
      ) : !data || !data.combined ? (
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
                value={formatCount(data.combined.current[field])}
              >
                <Delta
                  change={percentChange(
                    data.combined.current[field],
                    data.combined.previous[field],
                  )}
                  label="vs the previous 28 days"
                />
              </Stat>
            ))}
          </dl>
          <table className="o-dash-props">
            <thead>
              <tr>
                <th>Profile</th>
                <th>Views</th>
                <th>Calls</th>
                <th>Website clicks</th>
              </tr>
            </thead>
            <tbody>
              {data.profiles.map((row) => (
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
        </>
      )}
    </DashPanel>
  );
}
