import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Panel, PanelHead, Spinner } from "@/client/components/optic";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { getGbpScorecard, listGbpScoreProfiles } from "@/serverFunctions/gbp";
import { scoreTrend } from "@/shared/gbp/scoreTrend";
import { GbpScoreView } from "./GbpScoreView";

export type GbpScoreProfile = Awaited<
  ReturnType<typeof listGbpScoreProfiles>
>[number];

export const scoreProfilesKey = (projectId: string) =>
  ["gbpScoreProfiles", projectId] as const;

/** A score and a ranked fix list for every Business Profile on the project. */
export function GbpScorecards({ projectId }: { projectId: string }) {
  const profiles = useQuery({
    queryKey: scoreProfilesKey(projectId),
    queryFn: () => listGbpScoreProfiles({ data: { projectId } }),
    retry: false,
  });
  // Nothing linked yet: the card stays out of the way.
  if (!profiles.data || profiles.data.length === 0) return null;
  return (
    <Panel labelledBy="gbs-head">
      <PanelHead
        id="gbs-head"
        title="Business profile scorecards"
        count={profiles.data.length}
      />
      <p className="o-hint">
        Each profile is read from Google and scored on categories, reviews and
        replies, services, name, description, NAP match, photos, posts and
        contact details. The fixes are ordered by how many points they add.
      </p>
      <ul className="o-gbs-list">
        {profiles.data.map((profile) => (
          <ProfileRow
            key={profile.locationName}
            projectId={projectId}
            profile={profile}
            startOpen={profiles.data.length === 1}
          />
        ))}
      </ul>
    </Panel>
  );
}

function ProfileRow({
  projectId,
  profile,
  startOpen,
}: {
  projectId: string;
  profile: GbpScoreProfile;
  startOpen: boolean;
}) {
  const client = useQueryClient();
  const [open, setOpen] = useState(startOpen);
  const card = useQuery({
    queryKey: ["gbpScorecard", projectId, profile.locationName],
    queryFn: async () => {
      const result = await getGbpScorecard({
        data: { projectId, locationName: profile.locationName },
      });
      void client.invalidateQueries({ queryKey: scoreProfilesKey(projectId) });
      return result;
    },
    enabled: open,
    retry: false,
    staleTime: 10 * 60_000,
  });
  const trend = scoreTrend(profile.history);
  return (
    <li className="o-gbs-row">
      <div className="o-gbs-row-head">
        <b>{profile.title}</b>
        {trend.latest ? (
          <span className="o-hint">
            Last scored {trend.latest.score}
            {trend.change === null
              ? ""
              : `, ${trend.change >= 0 ? "+" : ""}${trend.change} vs a month ago`}
          </span>
        ) : null}
        <span className="o-grow" />
        <button
          type="button"
          className="o-btn o-btn-secondary o-sm"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? "Hide" : trend.latest ? "Check again" : "Score this profile"}
        </button>
      </div>
      {open && card.isFetching && !card.data ? (
        <p className="o-hint">
          <Spinner size="xs" /> Reading the profile, reviews, photos and
          website...
        </p>
      ) : null}
      {open && card.isError ? (
        <p className="o-hint">{getStandardErrorMessage(card.error)}</p>
      ) : null}
      {open && card.data ? (
        <GbpScoreView
          card={card.data.scorecard}
          warnings={card.data.warnings}
          keywordSource={card.data.keywordSource}
        />
      ) : null}
    </li>
  );
}
