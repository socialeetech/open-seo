import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { sort } from "remeda";
import { Spinner } from "@/client/components/optic";
import {
  scoreProfilesKey,
  type GbpScoreProfile,
} from "@/client/features/local-seo/GbpScorecards";
import { getGbpScorecard, listGbpScoreProfiles } from "@/serverFunctions/gbp";
import { averageChange, summarizeScores } from "@/shared/gbp/scoreSummary";
import { scoreTrend } from "@/shared/gbp/scoreTrend";
import { DashPanel, Delta, MetaParts, Stat } from "./parts";

const SHOWN = 6;
// A few at a time is quicker and still kind to Google's request quota.
const AT_ONCE = 3;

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

/** The profiles to read first: never scored, then the oldest score. */
const lastDay = (p: GbpScoreProfile) => p.history.at(-1)?.day ?? "";

function readingOrder(profiles: GbpScoreProfile[]) {
  return sort(profiles, (a, b) => lastDay(a).localeCompare(lastDay(b)));
}

/** How complete each Business Profile is, and how that score moved over the
 *  month. Reads our saved scores, so it makes no Google calls on load. */
export function GbpScorePanel({ projectId }: { projectId: string }) {
  const client = useQueryClient();
  const [done, setDone] = useState<{ read: number; of: number } | null>(null);
  const stop = useRef(false);
  const query = useQuery({
    queryKey: scoreProfilesKey(projectId),
    queryFn: () => listGbpScoreProfiles({ data: { projectId } }),
    staleTime: 30 * 60_000,
    retry: false,
  });
  const profiles = query.data;
  if (profiles && profiles.length === 0) return null;

  // A few at a time keeps each read inside the platform's request limits.
  const scoreAll = async () => {
    const queue = readingOrder(profiles ?? []);
    stop.current = false;
    let read = 0;
    setDone({ read, of: queue.length });
    const worker = async () => {
      for (;;) {
        const next = queue.shift();
        if (!next || stop.current) return;
        try {
          await getGbpScorecard({
            data: { projectId, locationName: next.locationName },
          });
        } catch {
          // One profile that can't be read shouldn't stop the rest.
        }
        read += 1;
        setDone({ read, of: read + queue.length });
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, worker));
    setDone(null);
    await client.invalidateQueries({ queryKey: scoreProfilesKey(projectId) });
  };

  const summary = profiles ? summarizeScores(profiles) : null;
  const change = profiles ? averageChange(profiles) : null;
  const weakest = profiles
    ? sort(profiles, (a, b) => {
        const x = scoreTrend(a.history).latest?.score ?? 101;
        const y = scoreTrend(b.history).latest?.score ?? 101;
        return x - y;
      }).slice(0, SHOWN)
    : [];
  const many = (profiles?.length ?? 0) > SHOWN;
  return (
    <DashPanel
      id="gbp-scores"
      wide
      title="Business profile scores"
      meta={
        summary ? (
          <MetaParts
            parts={[
              `${summary.scored} of ${summary.total} scored`,
              "out of 100",
            ]}
          />
        ) : null
      }
      action={
        done ? (
          <button
            type="button"
            className="o-btn o-btn-quiet o-sm"
            onClick={() => {
              stop.current = true;
            }}
          >
            <Spinner size="xs" /> {done.read} of {done.of} read. Stop
          </button>
        ) : (
          <button
            type="button"
            className="o-btn o-btn-secondary o-sm"
            disabled={!profiles}
            onClick={() => void scoreAll()}
          >
            Score all profiles
          </button>
        )
      }
    >
      {query.isError ? (
        <p className="o-dash-props-msg">Couldn't load the profile scores.</p>
      ) : !profiles || !summary ? (
        <p className="o-dash-props-msg">Loading…</p>
      ) : (
        <>
          {many && summary.average !== null ? (
            <dl className="o-dash-stats">
              <Stat label="Average score" value={String(summary.average)}>
                <Delta
                  change={change}
                  unit=" pts"
                  label="vs about a month ago"
                />
              </Stat>
              <Stat label="Below 60" value={String(summary.weak)} />
              <Stat
                label="Not scored yet"
                value={String(summary.total - summary.scored)}
              />
            </dl>
          ) : null}
          <table className="o-dash-props">
            <thead>
              <tr>
                <th>{many ? `Weakest ${SHOWN} profiles` : "Profile"}</th>
                <th>Score</th>
                <th>A month ago</th>
                <th>Change</th>
              </tr>
            </thead>
            <tbody>
              {weakest.map((profile) => (
                <Row key={profile.locationName} profile={profile} />
              ))}
            </tbody>
          </table>
          <p className="o-dash-props-msg">
            Scores are saved each time a profile is read, so the month on month
            change builds up as you re-score.{" "}
            <Link to="/p/$projectId/local-seo" params={{ projectId }}>
              {many
                ? `Open all ${profiles.length} scorecards`
                : "Open the scorecards for the fixes"}
            </Link>
            .
          </p>
        </>
      )}
    </DashPanel>
  );
}
