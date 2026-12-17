import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { GoogleSearchConsoleLogo } from "@/client/features/integrations/GoogleProductLogos";
import { Seg } from "@/client/components/optic";
import {
  formatCount,
  formatCtr,
} from "@/client/features/search-performance/SearchPerformanceColumns";
import { percentChange } from "@/client/components/MetricsTable";
import { listGscSites } from "@/serverFunctions/gsc";
import {
  addGscProperty,
  getCombinedGscPerformance,
  removeGscProperty,
} from "@/serverFunctions/gscProperties";
import { DashPanel, Delta, Stat } from "./parts";

const DAYS = [
  { value: 7, label: "7 days" },
  { value: 28, label: "28 days" },
  { value: 90, label: "90 days" },
] as const;

function propertyLabel(item: {
  siteUrl: string;
  platform: string | null;
  platformHandle: string | null;
}): string {
  if (item.platform) {
    const name = item.platform[0]?.toUpperCase() + item.platform.slice(1);
    return item.platformHandle ? `${name} ${item.platformHandle}` : name;
  }
  return item.siteUrl.replace(/^sc-domain:/, "").replace(/^https?:\/\//, "");
}

/**
 * Every Search Console property on the project added together: the website,
 * and YouTube or Instagram properties beside it. The main property still drives
 * the rest of the app; this card is where the extras live.
 */
export function AllSearchPropertiesPanel({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const [days, setDays] = useState<7 | 28 | 90>(28);
  const [choice, setChoice] = useState("");
  const combinedKey = ["combinedGsc", projectId] as const;

  const combined = useQuery({
    queryKey: [...combinedKey, days],
    queryFn: () => getCombinedGscPerformance({ data: { projectId, days } }),
    staleTime: 10 * 60_000,
  });
  const sites = useQuery({
    queryKey: ["gscSitesForProject", projectId],
    queryFn: () => listGscSites({ data: { projectId } }),
    staleTime: 5 * 60_000,
  });

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: combinedKey });
  const add = useMutation({
    mutationFn: (value: string) => {
      const [accountId, ...rest] = value.split("|");
      return addGscProperty({
        data: {
          projectId,
          accountId: accountId ?? "",
          siteUrl: rest.join("|"),
        },
      });
    },
    onSuccess: () => {
      setChoice("");
      return refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => removeGscProperty({ data: { projectId, id } }),
    onSuccess: refresh,
  });

  const data = combined.data;
  const taken = new Set(data?.properties.map((item) => item.siteUrl) ?? []);
  const options = (sites.data?.accounts ?? []).flatMap((account) =>
    account.sites
      .filter((site) => site.selectable && !taken.has(site.siteUrl))
      .map((site) => ({
        value: `${account.accountId}|${site.siteUrl}`,
        label: propertyLabel({
          siteUrl: site.siteUrl,
          platform: site.platformProperty?.platform ?? null,
          platformHandle: site.platformProperty?.handle ?? null,
        }),
      })),
  );

  return (
    <DashPanel
      id="all-search-properties"
      wide
      title="All search properties"
      icon={<GoogleSearchConsoleLogo className="size-4" />}
      action={
        <Seg
          size="sm"
          label="Days"
          value={days}
          onChange={setDays}
          options={DAYS.map((item) => ({ ...item }))}
        />
      }
    >
      {combined.isError ? (
        <p className="o-dash-props-msg">
          Couldn't load the combined numbers. Try again in a minute.
        </p>
      ) : !data ? (
        <p className="o-dash-props-msg">Loading…</p>
      ) : (
        <>
          <dl className="o-dash-stats">
            <Stat
              label="Clicks"
              value={formatCount(data.combined.current.clicks)}
            >
              <Delta
                change={percentChange(
                  data.combined.current.clicks,
                  data.combined.previous.clicks,
                )}
                label={`vs the previous ${days} days`}
              />
            </Stat>
            <Stat
              label="Impressions"
              value={formatCount(data.combined.current.impressions)}
            >
              <Delta
                change={percentChange(
                  data.combined.current.impressions,
                  data.combined.previous.impressions,
                )}
                label={`vs the previous ${days} days`}
              />
            </Stat>
            <Stat label="CTR" value={formatCtr(data.combined.current.ctr)} />
          </dl>
          <table className="o-dash-props">
            <thead>
              <tr>
                <th>Property</th>
                <th>Clicks</th>
                <th>Impressions</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {data.properties.map((item) => (
                <tr key={item.id}>
                  <td>
                    {propertyLabel(item)}
                    {item.kind === "primary" ? " (main)" : ""}
                  </td>
                  <td>
                    {item.current ? formatCount(item.current.clicks) : "-"}
                  </td>
                  <td>
                    {item.current ? formatCount(item.current.impressions) : "-"}
                    {item.error ? ` (${item.error})` : ""}
                  </td>
                  <td>
                    {item.kind === "extra" ? (
                      <button
                        type="button"
                        className="o-link"
                        disabled={remove.isPending}
                        onClick={() => remove.mutate(item.id)}
                      >
                        Remove
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <div className="o-dash-props-add">
        <select
          aria-label="Search Console property to add"
          value={choice}
          onChange={(event) => setChoice(event.target.value)}
        >
          <option value="">Add a property…</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={!choice || add.isPending}
          onClick={() => add.mutate(choice)}
        >
          Add
        </button>
      </div>
      {add.isError ? (
        <p className="o-dash-props-msg">That property couldn't be added.</p>
      ) : null}
    </DashPanel>
  );
}
