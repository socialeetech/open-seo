import { useQuery } from "@tanstack/react-query";
import { CheckCircleIcon } from "@phosphor-icons/react";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { scoreTrend } from "@/shared/gbp/scoreTrend";
import { PageSpeedSection } from "./PageSpeedSection";
import { pageScoreDetailQuery, scoreTone } from "./pageScoreQueries";

const BASIS: Record<string, string> = {
  google: "Google guidance",
  practice: "Common practice",
  data: "Your data",
};

/** One page's score, the checks behind it and the fixes, biggest gain first.
 *  Built live from the stored numbers, so it is always today's reading. */
export function PageScoreDetail({
  projectId,
  page,
}: {
  projectId: string;
  page: string;
}) {
  const query = useQuery(pageScoreDetailQuery(projectId, page));
  if (query.isPending) return <p className="o-hint">Reading the page...</p>;
  if (query.isError) {
    return <p className="o-hint">{getStandardErrorMessage(query.error)}</p>;
  }
  const data = query.data;
  if (!data) {
    return <p className="o-hint">This page isn't in the stored data now.</p>;
  }
  const { card } = data;
  const trend = scoreTrend(data.history);
  return (
    <div className="o-gbs-view">
      <div className="o-gbs-top">
        <div
          className={`o-gbs-score ${card.score === null ? "" : scoreTone(card.score)}`}
        >
          <b>{card.score ?? "-"}</b>
          <span>/ 100</span>
        </div>
        <div>
          <p className="o-gbs-label">
            {card.label ?? "Not enough data to score this page"}
          </p>
          {card.focus ? <p className="o-hint">{card.focus}</p> : null}
          {trend.change !== null ? (
            <p className="o-hint">
              {trend.change === 0
                ? "Unchanged from about a month ago."
                : `${trend.change > 0 ? "Up" : "Down"} ${Math.abs(trend.change)} points on about a month ago.`}
            </p>
          ) : null}
          {card.skipped.length ? (
            <p className="o-hint">
              Left out because they couldn't be read: {card.skipped.join(", ")}.
            </p>
          ) : null}
        </div>
      </div>

      <table className="o-gbs-checks">
        <thead>
          <tr>
            <th>Check</th>
            <th>Weight</th>
            <th>Score</th>
            <th>What we found</th>
          </tr>
        </thead>
        <tbody>
          {card.checks.map((check) => {
            const pct =
              check.points === null ? null : Math.round(check.points * 100);
            return (
              <tr key={check.id}>
                <td>
                  {check.label}
                  <div className="o-hint">{check.group}</div>
                </td>
                <td data-label="Weight">{check.weight}%</td>
                <td data-label="Score">
                  {pct === null ? (
                    "-"
                  ) : (
                    <span
                      className="o-gbs-bar"
                      aria-label={`${pct} out of 100`}
                    >
                      <i
                        className={scoreTone(pct)}
                        style={{ width: `${pct}%` }}
                      />
                      <em>{pct}</em>
                    </span>
                  )}
                </td>
                <td data-label="Found">{check.summary}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <PageSpeedSection projectId={projectId} page={page} speed={data.speed} />

      <h3 className="o-gbs-h">What to fix first</h3>
      {card.actions.length === 0 ? (
        <p className="o-hint">
          <CheckCircleIcon aria-hidden /> Nothing to fix from what we could
          read.
        </p>
      ) : (
        <ol className="o-gbs-actions">
          {card.actions.map((action) => (
            <li key={`${action.checkId}-${action.title}`}>
              <div className="o-gbs-action-head">
                <b>{action.title}</b>
                <span className="o-gbs-gain">
                  {action.gain > 0 ? `+${action.gain} points` : "Optional"}
                </span>
                <span className="o-gbs-basis">{BASIS[action.basis]}</span>
              </div>
              <p className="o-hint">{action.checkLabel}</p>
              <ul>
                {action.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
      <p className="o-hint">
        The weights order the work; they aren't Google's. No tool can know the
        real ones. Google says it shows the most relevant page even when page
        experience is weak, so fix a low check when it's cheap and don't chase
        100.
      </p>
    </div>
  );
}
