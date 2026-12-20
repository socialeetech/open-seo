import { CheckCircleIcon } from "@phosphor-icons/react";
import type { Scorecard } from "@/shared/gbp/scoreTypes";

const BASIS: Record<string, string> = {
  google: "Google guidance",
  practice: "Common practice",
  data: "Your data",
};

function tone(score: number): string {
  if (score >= 80) return "o-good";
  if (score >= 60) return "o-warn";
  return "o-bad";
}

/** The score, the checks behind it and the fixes, biggest gain first. */
export function GbpScoreView({
  card,
  warnings,
  keywordSource,
}: {
  card: Scorecard;
  warnings: string[];
  keywordSource: "tracked" | "google" | "none";
}) {
  return (
    <div className="o-gbs-view">
      <div className="o-gbs-top">
        <div
          className={`o-gbs-score ${card.score === null ? "" : tone(card.score)}`}
        >
          <b>{card.score ?? "-"}</b>
          <span>/ 100</span>
        </div>
        <div>
          <p className="o-gbs-label">
            {card.label ?? "Couldn't score this profile"}
          </p>
          <p className="o-hint">
            {keywordSource === "tracked"
              ? "Keywords come from the ones tracked for this business."
              : "No tracker for this profile, so keywords come from the searches Google says found it."}
            {card.skipped.length
              ? ` Left out because they couldn't be read: ${card.skipped.join(", ")}.`
              : ""}
          </p>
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
                <td>{check.label}</td>
                <td data-label="Weight">{check.weight}%</td>
                <td data-label="Score">
                  {pct === null ? (
                    "-"
                  ) : (
                    <span
                      className="o-gbs-bar"
                      aria-label={`${pct} out of 100`}
                    >
                      <i className={tone(pct)} style={{ width: `${pct}%` }} />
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

      {warnings.length > 0 ? (
        <p className="o-hint">{warnings.join(" ")}</p>
      ) : null}
      <p className="o-hint">
        The weights come from what local SEO experts rate highest in
        Whitespark's 2026 ranking factors survey: the primary category first,
        then reviews, then a complete profile. Nobody outside Google knows the
        real weights, so treat the score as a way to order the work, not as a
        ranking.
      </p>
    </div>
  );
}
