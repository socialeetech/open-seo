import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Seg } from "@/client/components/optic";
import { formatCount } from "@/client/features/search-performance/SearchPerformanceColumns";
import { percentChange } from "@/client/components/MetricsTable";
import { getBingSummary } from "@/serverFunctions/bing";
import { DashPanel, Delta, Stat } from "./parts";

const DAYS = [
  { value: 7, label: "7 days" },
  { value: 28, label: "28 days" },
  { value: 90, label: "90 days" },
] as const;

/**
 * Bing's own clicks and impressions. Bing feeds Copilot and, through its
 * index, other AI tools, so it matters beyond its small share of searches.
 */
export function BingPanel({ projectId }: { projectId: string }) {
  const [days, setDays] = useState<7 | 28 | 90>(28);
  const query = useQuery({
    queryKey: ["bingSummary", projectId, days],
    queryFn: () => getBingSummary({ data: { projectId, days } }),
    staleTime: 30 * 60_000,
    retry: false,
  });
  const data = query.data;
  const summary = data?.connected ? data.summary : null;
  return (
    <DashPanel
      id="bing-webmaster"
      wide
      title="Bing Webmaster"
      action={
        data?.connected ? (
          <Seg
            size="sm"
            label="Days"
            value={days}
            onChange={setDays}
            options={DAYS.map((item) => ({ ...item }))}
          />
        ) : null
      }
    >
      {query.isError ? (
        <p className="o-dash-props-msg">
          Couldn't read Bing. Check the site is verified in Bing Webmaster Tools
          and the API key is current.
        </p>
      ) : !data ? (
        <p className="o-dash-props-msg">Loading…</p>
      ) : !data.connected ? (
        <p className="o-dash-props-msg">
          Not connected. Create an API key in Bing Webmaster Tools (Settings,
          API access) and save it as the GitHub secret BING_WEBMASTER_API_KEY,
          then deploy.
        </p>
      ) : !summary ? (
        <p className="o-dash-props-msg">Add the website in project settings.</p>
      ) : (
        <>
          <dl className="o-dash-stats">
            <Stat label="Clicks" value={formatCount(summary.current.clicks)}>
              <Delta
                change={percentChange(
                  summary.current.clicks,
                  summary.previous.clicks,
                )}
                label={`vs the previous ${days} days`}
              />
            </Stat>
            <Stat
              label="Impressions"
              value={formatCount(summary.current.impressions)}
            >
              <Delta
                change={percentChange(
                  summary.current.impressions,
                  summary.previous.impressions,
                )}
                label={`vs the previous ${days} days`}
              />
            </Stat>
          </dl>
          <table className="o-dash-props">
            <thead>
              <tr>
                <th>Top Bing searches</th>
                <th>Clicks</th>
                <th>Impressions</th>
                <th>Position</th>
              </tr>
            </thead>
            <tbody>
              {summary.queries.map((row) => (
                <tr key={row.label}>
                  <td>{row.label}</td>
                  <td>{formatCount(row.clicks)}</td>
                  <td>{formatCount(row.impressions)}</td>
                  <td>{row.position ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="o-dash-props-msg">
            Bing groups its numbers by week, so short windows can look lumpy.
          </p>
        </>
      )}
    </DashPanel>
  );
}
