import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Spinner } from "@/client/components/optic";
import {
  scoreProfilesKey,
  type GbpScoreProfile,
} from "@/client/features/local-seo/GbpScorecards";
import { getGbpScorecard, listGbpScoreProfiles } from "@/serverFunctions/gbp";
import { scoreTrend } from "@/shared/gbp/scoreTrend";
import { DashPanel, Delta, MetaParts } from "./parts";

function Row({ profile }: { profile: GbpScoreProfile }) {
  const trend = scoreTrend(profile.history);
  return (
    <tr>
      <td>{profile.title}</td>
      <td>{trend.latest ? trend.latest.score : "Not scored yet"}</td>
      <td>{trend.monthAgo ? trend.monthAgo.score : "-"}</td>
      <td>
        {trend.change === null ? (
          "-"
        ) : (
          <Delta
            change={trend.change}
            unit=" pts"
            label="vs about a month ago"
          />
        )}
      </td>
    </tr>
  );
}

/** How complete each Business Profile is, and how that score moved over the
 *  month. Reads our saved scores, so it makes no Google calls on load. */
export function GbpScorePanel({ projectId }: { projectId: string }) {
  const client = useQueryClient();
  const [running, setRunning] = useState<string | null>(null);
  const query = useQuery({
    queryKey: scoreProfilesKey(projectId),
    queryFn: () => listGbpScoreProfiles({ data: { projectId } }),
    staleTime: 30 * 60_000,
    retry: false,
  });
  const profiles = query.data;
  if (profiles && profiles.length === 0) return null;

  // One profile at a time keeps each read inside the platform's request limits.
  const scoreAll = async () => {
    for (const profile of profiles ?? []) {
      setRunning(profile.title);
      try {
        await getGbpScorecard({
          data: { projectId, locationName: profile.locationName },
        });
      } catch {
        // A profile that can't be read shows as not scored; carry on with the rest.
      }
    }
    setRunning(null);
    await client.invalidateQueries({ queryKey: scoreProfilesKey(projectId) });
  };

  const scored = profiles?.filter((p) => p.history.length > 0).length ?? 0;
  return (
    <DashPanel
      id="gbp-scores"
      wide
      title="Business profile scores"
      meta={
        profiles ? (
          <MetaParts
            parts={[`${scored} of ${profiles.length} scored`, "out of 100"]}
          />
        ) : null
      }
      action={
        <button
          type="button"
          className="o-btn o-btn-secondary o-sm"
          disabled={running !== null || !profiles}
          onClick={() => void scoreAll()}
        >
          {running ? <Spinner size="xs" /> : null}
          {running ? `Reading ${running}` : "Score all profiles"}
        </button>
      }
    >
      {query.isError ? (
        <p className="o-dash-props-msg">Couldn't load the profile scores.</p>
      ) : !profiles ? (
        <p className="o-dash-props-msg">Loading…</p>
      ) : (
        <>
          <table className="o-dash-props">
            <thead>
              <tr>
                <th>Profile</th>
                <th>Score</th>
                <th>A month ago</th>
                <th>Change</th>
              </tr>
            </thead>
            <tbody>
              {profiles.map((profile) => (
                <Row key={profile.locationName} profile={profile} />
              ))}
            </tbody>
          </table>
          <p className="o-dash-props-msg">
            Scores are saved each time a profile is read, so the month on month
            change builds up as you re-score.{" "}
            <Link to="/p/$projectId/local-seo" params={{ projectId }}>
              Open the scorecards for the fixes
            </Link>
            .
          </p>
        </>
      )}
    </DashPanel>
  );
}
