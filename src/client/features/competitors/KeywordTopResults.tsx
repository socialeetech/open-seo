import { useQuery } from "@tanstack/react-query";
import { getKeywordTopResults } from "@/serverFunctions/competitors";
import { useCompetitorActions } from "./useCompetitorActions";

/** Who holds the top 10 for one tracked keyword, with a button to add any of
 *  them as a competitor. Fills in from the next rank check. */
export function KeywordTopResults({
  projectId,
  configId,
  trackingKeywordId,
  device,
}: {
  projectId: string;
  configId: string;
  trackingKeywordId: string;
  device: "desktop" | "mobile";
}) {
  const query = useQuery({
    queryKey: [
      "keywordTopResults",
      projectId,
      configId,
      trackingKeywordId,
      device,
    ],
    queryFn: () =>
      getKeywordTopResults({
        data: { projectId, configId, trackingKeywordId, device },
      }),
  });
  const { add } = useCompetitorActions(projectId);

  return (
    <section className="rt-history-chart">
      <div className="o-sub-head">
        <h3 className="o-sub-title">Top 10 on Google</h3>
      </div>
      {query.isPending ? (
        <p className="o-hint">Loading...</p>
      ) : query.isError ? (
        <p className="o-hint" role="alert">
          Couldn't load the top 10.
        </p>
      ) : query.data.length === 0 ? (
        <p className="o-hint">
          Saved from the next rank check. Checks run before this update didn't
          keep the results.
        </p>
      ) : (
        <ol className="grid gap-1 text-[13px]">
          {query.data.map((row) => (
            <li
              key={row.rank}
              className="grid grid-cols-[1.5rem_1fr_auto] items-baseline gap-2"
            >
              <span className="tabular-nums text-[var(--o-ink-3)]">
                {row.rank}
              </span>
              <span className="min-w-0">
                <a
                  href={row.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block truncate font-medium hover:underline"
                  title={row.url}
                >
                  {row.title ?? row.domain}
                </a>
                <span className="block truncate text-[12px] text-[var(--o-ink-3)]">
                  {row.domain}
                </span>
              </span>
              {row.isOwn ? (
                <span className="text-[12px] text-[var(--o-ink-2)]">You</span>
              ) : row.tracked ? (
                <span className="text-[12px] text-[var(--o-ink-2)]">
                  Competitor
                </span>
              ) : (
                <button
                  type="button"
                  className="o-btn o-btn-quiet o-sm"
                  disabled={add.isPending}
                  onClick={() => add.mutate(row.domain)}
                >
                  Add competitor
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
