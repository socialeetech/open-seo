import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { pageScoresQuery } from "@/client/features/page-score/pageScoreQueries";
import { pathOf } from "@/client/features/seo-lab/pageLabels";
import { DashPanel, Delta, MetaParts, Stat } from "./parts";

const SHOWN = 6;

/** How well each page is set up, and how that average moved over the month.
 *  Reads the saved scores, so it makes no calls to Google on load. */
export function PageScorePanel({ projectId }: { projectId: string }) {
  const query = useQuery(pageScoresQuery(projectId));
  const data = query.data;
  if (data && data.pages.length === 0) return null;
  const weakest = data?.pages.slice(0, SHOWN) ?? [];
  return (
    <DashPanel
      id="page-scores"
      wide
      title="Page scores"
      meta={
        data ? (
          <MetaParts
            parts={[`${data.summary.scored} pages scored`, "out of 100"]}
          />
        ) : null
      }
    >
      {query.isError ? (
        <p className="o-dash-props-msg">Couldn't load the page scores.</p>
      ) : !data ? (
        <p className="o-dash-props-msg">Loading…</p>
      ) : (
        <>
          <dl className="o-dash-stats">
            <Stat
              label="Average score"
              value={String(data.summary.average ?? "-")}
            >
              <Delta
                change={data.summary.change}
                unit=" pts"
                label="vs about a month ago"
              />
            </Stat>
            <Stat label="Below 60" value={String(data.summary.weak)} />
          </dl>
          <table className="o-dash-props">
            <thead>
              <tr>
                <th>Weakest pages</th>
                <th>Score</th>
                <th>Change</th>
                <th>Costs it the most</th>
              </tr>
            </thead>
            <tbody>
              {weakest.map((page) => (
                <tr key={page.page}>
                  <td title={page.url}>{page.title || pathOf(page.url)}</td>
                  <td>{page.score}</td>
                  <td>
                    {page.change === null ? (
                      "-"
                    ) : (
                      <Delta
                        change={page.change}
                        unit=" pts"
                        label="vs about a month ago"
                      />
                    )}
                  </td>
                  <td>{page.weakest?.label ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="o-dash-props-msg">
            Scores are saved each round (monthly by default), so the month on
            month change builds up on its own.{" "}
            <Link to="/p/$projectId/pages" params={{ projectId }}>
              Open every page's score and fixes on the Pages screen
            </Link>
            .
          </p>
        </>
      )}
    </DashPanel>
  );
}
