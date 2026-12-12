import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { TargetIcon, WarningIcon } from "@phosphor-icons/react";
import {
  ExportMenu,
  fmtInt,
  PageFrame,
  PageHead,
  Panel,
  PanelHead,
  SectionMessage,
} from "@/client/components/optic";
import { exportRows } from "@/client/lib/exportRows";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { parseDbTimestamp } from "@/client/lib/db-timestamp";
import { getCompetitorOverview } from "@/serverFunctions/competitors";
import {
  competitorsQueryKey,
  useCompetitorActions,
} from "./useCompetitorActions";

type Overview = Awaited<ReturnType<typeof getCompetitorOverview>>;

/** Competitors, found from who actually ranks next to the site on Google for
 *  the keywords it tracks, plus any domain added by hand. */
export function CompetitorsPage({ projectId }: { projectId: string }) {
  const query = useQuery({
    queryKey: competitorsQueryKey(projectId),
    queryFn: () => getCompetitorOverview({ data: { projectId } }),
  });
  return (
    <PageFrame
      head={
        <PageHead
          title="Competitors"
          description="Who ranks in Google's top 10 for the keywords you track. Add the ones that matter."
        />
      }
    >
      <div className="grid gap-4">
        {query.isPending ? <p className="o-hint">Loading...</p> : null}
        {query.isError ? (
          <Panel>
            <SectionMessage
              icon={WarningIcon}
              tone="warn"
              title="Competitors couldn't load"
            >
              {getStandardErrorMessage(query.error)}
            </SectionMessage>
          </Panel>
        ) : null}
        {query.data ? <Body projectId={projectId} data={query.data} /> : null}
      </div>
    </PageFrame>
  );
}

function Body({ projectId, data }: { projectId: string; data: Overview }) {
  const { add, remove } = useCompetitorActions(projectId);
  const [hidePlatforms, setHidePlatforms] = useState(true);
  const [typed, setTyped] = useState("");
  const rows = data.rows.filter((row) => !(hidePlatforms && row.platform));

  const exportOverlap = (format: "csv" | "excel" | "sheets") =>
    exportRows({
      format,
      feature: "competitors",
      filename: "competitors",
      headers: [
        "Domain",
        "Keywords in top 10",
        "Share of tracked keywords",
        "Average position",
        "Best position",
        "Page that ranks most",
        "Example keywords",
        "Added as competitor",
      ],
      rows: data.rows.map((row) => [
        row.domain,
        row.keywords,
        `${Math.round(row.share * 100)}%`,
        row.avgRank.toFixed(1),
        row.bestRank,
        row.topUrl,
        row.samples.map((s) => `${s.keyword} (${s.rank})`).join("; "),
        row.tracked ? "yes" : "no",
      ]),
    });

  return (
    <>
      <Panel labelledBy="comp-tracked">
        <PanelHead
          id="comp-tracked"
          title="Your competitors"
          count={data.tracked.length}
        />
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const domain = typed.trim();
            if (!domain) return;
            add.mutate(domain, { onSuccess: () => setTyped("") });
          }}
        >
          <input
            className="o-input min-w-[220px] flex-1"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            placeholder="Add a domain, like unicommerce.com"
            aria-label="Competitor domain"
          />
          <button
            type="submit"
            className="o-btn o-btn-secondary"
            disabled={add.isPending || typed.trim() === ""}
          >
            Add
          </button>
        </form>
        {data.tracked.length === 0 ? (
          <p className="o-hint">
            None yet. Add one above or from the table below.
          </p>
        ) : (
          <table className="w-full text-[13px]">
            <thead className="text-left text-[12px] text-[var(--o-ink-2)]">
              <tr>
                <th className="py-2 pr-3 font-medium">Domain</th>
                <th className="py-2 pr-3 text-right font-medium">
                  Shared keywords
                </th>
                <th className="py-2 pr-3 text-right font-medium">
                  Avg position
                </th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {data.tracked.map((row) => (
                <tr key={row.domain}>
                  <td className="py-1.5 pr-3">
                    <div className="font-medium">{row.domain}</div>
                    {row.name || row.notes ? (
                      <div className="text-[12px] text-[var(--o-ink-3)]">
                        {[row.name, row.notes].filter(Boolean).join(" - ")}
                      </div>
                    ) : null}
                  </td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">
                    {row.keywords > 0 ? row.keywords : "-"}
                  </td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">
                    {row.avgRank === null ? "-" : row.avgRank.toFixed(1)}
                  </td>
                  <td className="py-1.5 text-right">
                    <button
                      type="button"
                      className="o-btn o-btn-quiet o-sm"
                      disabled={remove.isPending}
                      onClick={() => remove.mutate(row.domain)}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>

      <Panel labelledBy="comp-overlap">
        <PanelHead
          id="comp-overlap"
          title="Ranking next to you"
          count={rows.length}
          actions={
            data.rows.length > 0 ? (
              <ExportMenu label="Export" onExport={exportOverlap} />
            ) : null
          }
        />
        {data.trackers === 0 ? (
          <SectionMessage
            icon={TargetIcon}
            size="page"
            title="No rank tracker yet"
          >
            Competitors are found from the top 10 of the keywords you track.{" "}
            <Link
              to="/p/$projectId/rank-tracking"
              params={{ projectId }}
              className="underline"
            >
              Set up rank tracking
            </Link>{" "}
            and run a check.
          </SectionMessage>
        ) : data.keywordsWithResults === 0 ? (
          <p className="o-hint">
            No top 10 saved yet. It's saved on every rank check from now on, so
            run a check on a tracker to fill this in.
          </p>
        ) : (
          <>
            <p className="o-hint">
              {`Based on ${fmtInt(data.keywordsWithResults)} of ${fmtInt(data.trackedKeywords)} tracked keywords${
                data.lastCheckedAt
                  ? `, last saved ${parseDbTimestamp(data.lastCheckedAt).toLocaleDateString()}`
                  : ""
              }. A domain that shows up for many of them is competing for the same searchers.`}
            </p>
            <label className="flex items-center gap-2 text-[13px]">
              <input
                type="checkbox"
                checked={hidePlatforms}
                onChange={(event) => setHidePlatforms(event.target.checked)}
              />
              Hide social and community sites (YouTube, Quora, Reddit...)
            </label>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-[13px]">
                <thead className="text-left text-[12px] text-[var(--o-ink-2)]">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Domain</th>
                    <th className="py-2 pr-3 text-right font-medium">
                      Keywords
                    </th>
                    <th className="py-2 pr-3 text-right font-medium">
                      Avg pos
                    </th>
                    <th className="py-2 pr-3 font-medium">Where it ranks</th>
                    <th className="py-2" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.domain} className="align-top">
                      <td className="max-w-[240px] py-2 pr-3">
                        <div className="font-medium">{row.domain}</div>
                        <a
                          href={row.topUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block truncate text-[12px] text-[var(--o-ink-3)] hover:underline"
                          title={row.topUrl}
                        >
                          {row.topUrl.replace(/^https?:\/\/(www\.)?/, "")}
                        </a>
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums">
                        {`${row.keywords} (${Math.round(row.share * 100)}%)`}
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums">
                        {row.avgRank.toFixed(1)}
                      </td>
                      <td className="py-2 pr-3 text-[12px] text-[var(--o-ink-2)]">
                        {row.samples
                          .map((s) => `${s.keyword} (${s.rank})`)
                          .join(", ")}
                      </td>
                      <td className="py-2 text-right">
                        {row.tracked ? (
                          <span className="text-[12px] text-[var(--o-ink-2)]">
                            Added
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="o-btn o-btn-secondary o-sm"
                            disabled={add.isPending}
                            onClick={() => add.mutate(row.domain)}
                          >
                            Add competitor
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Panel>
    </>
  );
}
