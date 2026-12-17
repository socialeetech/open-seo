import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { PageFrame, PageHead, Panel } from "@/client/components/optic";
import { formatCount } from "@/client/features/search-performance/SearchPerformanceColumns";
import { getKeywordSurfaces } from "@/serverFunctions/keywordSurfaces";

function label(item: {
  siteUrl: string;
  platform: string | null;
  platformHandle: string | null;
}) {
  if (item.platform) {
    const name = item.platform[0]?.toUpperCase() + item.platform.slice(1);
    return item.platformHandle ? `${name} ${item.platformHandle}` : name;
  }
  return item.siteUrl.replace(/^sc-domain:/, "").replace(/^https?:\/\//, "");
}

/** One keyword across the website, YouTube, Business Profiles and AI Overview. */
export function KeywordViewPage({ projectId }: { projectId: string }) {
  const [draft, setDraft] = useState("");
  const [keyword, setKeyword] = useState("");
  const query = useQuery({
    queryKey: ["keywordSurfaces", projectId, keyword],
    queryFn: () => getKeywordSurfaces({ data: { projectId, keyword } }),
    enabled: keyword.length >= 2,
    staleTime: 10 * 60_000,
    retry: false,
  });
  const data = query.data;
  return (
    <PageFrame
      head={
        <PageHead
          title="Keyword view"
          description="Where one keyword shows up: your site, YouTube, Business Profiles and Google's AI Overview. Free sources only."
        />
      }
    >
      <div className="grid gap-4">
        <Panel labelledBy="keyword-view-search">
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              setKeyword(draft.trim());
            }}
          >
            <input
              aria-label="Keyword"
              placeholder="d2c marketing agency in india"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
            />
            <button
              type="submit"
              className="o-btn o-sm o-btn-primary"
              disabled={draft.trim().length < 2 || query.isFetching}
            >
              {query.isFetching ? "Looking..." : "Look up"}
            </button>
          </form>
        </Panel>
        {query.isError ? (
          <p className="o-hint" role="alert">
            Couldn't read that keyword. Try again in a minute.
          </p>
        ) : null}
        {data ? (
          <>
            <Panel labelledBy="kv-search">
              <h3 id="kv-search" className="o-h3">
                Search (28 days, includes searches containing the keyword)
              </h3>
              {data.search.length === 0 ? (
                <p className="o-hint">Connect Search Console in settings.</p>
              ) : (
                <table className="o-dash-props">
                  <thead>
                    <tr>
                      <th>Property</th>
                      <th>Clicks</th>
                      <th>Impressions</th>
                      <th>Avg position</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.search.map((row) => (
                      <tr key={row.id}>
                        <td>{label(row)}</td>
                        <td>{formatCount(row.clicks)}</td>
                        <td>
                          {formatCount(row.impressions)}
                          {row.error ? ` (${row.error})` : ""}
                        </td>
                        <td>
                          {row.position === null
                            ? "-"
                            : row.position.toFixed(1)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Panel>
            <Panel labelledBy="kv-rank">
              <h3 id="kv-rank" className="o-h3">
                Google results and AI Overview
              </h3>
              {data.rank ? (
                <p>
                  {data.rank.bestPosition === null
                    ? "Not in the top 20."
                    : `Best position ${data.rank.bestPosition}${data.rank.url ? ` (${data.rank.url})` : ""}.`}{" "}
                  {data.rank.aiOverview
                    ? "Google shows an AI Overview for this keyword."
                    : "No AI Overview seen on the last check."}
                </p>
              ) : (
                <p className="o-hint">
                  This keyword isn't in rank tracking yet. Add it there to see
                  its position and AI Overview.
                </p>
              )}
            </Panel>
            <Panel labelledBy="kv-gmb">
              <h3 id="kv-gmb" className="o-h3">
                Business Profiles (last full month)
              </h3>
              {data.profiles.length === 0 ? (
                <p className="o-hint">No Business Profiles linked.</p>
              ) : (
                <table className="o-dash-props">
                  <thead>
                    <tr>
                      <th>Profile</th>
                      <th>Searches that showed it</th>
                      <th>Matching terms</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.profiles.map((row) => (
                      <tr key={row.title}>
                        <td>{row.title}</td>
                        <td>
                          {formatCount(row.impressions)}
                          {row.error ? ` (${row.error})` : ""}
                        </td>
                        <td>{row.terms.join(", ") || "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Panel>
          </>
        ) : null}
      </div>
    </PageFrame>
  );
}
