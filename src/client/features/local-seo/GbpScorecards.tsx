import { useMemo, useState } from "react";
import { sort } from "remeda";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Panel, PanelHead, Spinner } from "@/client/components/optic";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import {
  getGbpSavedScorecard,
  getGbpScorecard,
  listGbpScoreProfiles,
} from "@/serverFunctions/gbp";
import { averageChange, summarizeScores } from "@/shared/gbp/scoreSummary";
import { scoreTrend } from "@/shared/gbp/scoreTrend";
import { GbpScoreSchedule } from "./GbpScoreSchedule";
import { GbpScoreView } from "./GbpScoreView";

export type GbpScoreProfile = Awaited<
  ReturnType<typeof listGbpScoreProfiles>
>[number];

export const scoreProfilesKey = (projectId: string) =>
  ["gbpScoreProfiles", projectId] as const;

const PAGE = 20;
const MANY = 6;

type Order = "weakest" | "name" | "unscored";

function sortProfiles(profiles: GbpScoreProfile[], order: Order) {
  const score = (p: GbpScoreProfile) => scoreTrend(p.history).latest?.score;
  return sort(profiles, (a, b) => {
    if (order === "name") return a.title.localeCompare(b.title);
    const x = score(a);
    const y = score(b);
    if (order === "unscored") {
      if ((x === undefined) !== (y === undefined))
        return x === undefined ? -1 : 1;
      return (x ?? 0) - (y ?? 0);
    }
    // Weakest first, the ones never scored at the end.
    if (x === undefined && y === undefined)
      return a.title.localeCompare(b.title);
    if (x === undefined) return 1;
    if (y === undefined) return -1;
    return x - y;
  });
}

/** A score and a ranked fix list for every Business Profile on the project. */
export function GbpScorecards({ projectId }: { projectId: string }) {
  const profiles = useQuery({
    queryKey: scoreProfilesKey(projectId),
    queryFn: () => listGbpScoreProfiles({ data: { projectId } }),
    retry: false,
  });
  const [find, setFind] = useState("");
  const [order, setOrder] = useState<Order>("weakest");
  const [limit, setLimit] = useState(PAGE);
  const all = profiles.data;
  const rows = useMemo(() => {
    const needle = find.trim().toLowerCase();
    const kept = (all ?? []).filter(
      (p) => !needle || p.title.toLowerCase().includes(needle),
    );
    return sortProfiles(kept, order);
  }, [all, find, order]);
  // Nothing linked yet: the card stays out of the way.
  if (!all || all.length === 0) return null;
  const summary = summarizeScores(all);
  const change = averageChange(all);
  const many = all.length > MANY;
  return (
    <Panel labelledBy="gbs-head">
      <PanelHead
        id="gbs-head"
        title="Business profile scorecards"
        count={all.length}
      />
      <p className="o-hint">
        Each profile is read from Google and scored on categories, reviews and
        replies, services, name, description, NAP match, photos, posts and
        contact details. The fixes are ordered by how many points they add.
      </p>
      <GbpScoreSchedule projectId={projectId} />
      {summary.scored > 0 ? (
        <p className="text-[13px]">
          <b>{summary.scored}</b> of {summary.total} scored, average{" "}
          <b>{summary.average}</b>
          {change === null
            ? ""
            : ` (${change >= 0 ? "+" : ""}${change} vs a month ago)`}
          {summary.weak > 0 ? `, ${summary.weak} below 60` : ""}.
        </p>
      ) : null}
      {many ? (
        <div className="o-ws-extra-tools">
          <input
            type="search"
            className="o-input"
            value={find}
            placeholder="Search profiles"
            aria-label="Search profiles"
            onChange={(event) => {
              setFind(event.currentTarget.value);
              setLimit(PAGE);
            }}
          />
          <select
            className="o-input"
            value={order}
            aria-label="Order profiles"
            onChange={(event) => {
              const next = ORDERS.find((o) => o === event.currentTarget.value);
              if (next) setOrder(next);
            }}
          >
            <option value="weakest">Weakest first</option>
            <option value="unscored">Not scored first</option>
            <option value="name">By name</option>
          </select>
        </div>
      ) : null}
      <ul className="o-gbs-list">
        {rows.slice(0, limit).map((profile) => (
          <ProfileRow
            key={profile.locationName}
            projectId={projectId}
            profile={profile}
            startOpen={all.length === 1}
          />
        ))}
      </ul>
      {rows.length === 0 ? (
        <p className="o-hint">No profile matches that search.</p>
      ) : null}
      {rows.length > limit ? (
        <button
          type="button"
          className="o-btn o-btn-secondary o-sm mt-2"
          onClick={() => setLimit(limit + PAGE)}
        >
          Show {Math.min(PAGE, rows.length - limit)} more ({rows.length - limit}{" "}
          left)
        </button>
      ) : null}
    </Panel>
  );
}

const ORDERS: Order[] = ["weakest", "unscored", "name"];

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
  // Open the saved scorecard first (no Google calls); read fresh only when
  // none is saved yet or the person asks to score again.
  const [fresh, setFresh] = useState(false);
  const card = useQuery({
    queryKey: ["gbpScorecard", projectId, profile.locationName, fresh],
    queryFn: async () => {
      if (!fresh) {
        const saved = await getGbpSavedScorecard({
          data: { projectId, locationName: profile.locationName },
        });
        if (saved) return { ...saved, scoredOn: saved.scoredOn };
      }
      const result = await getGbpScorecard({
        data: { projectId, locationName: profile.locationName },
      });
      void client.invalidateQueries({ queryKey: scoreProfilesKey(projectId) });
      return { ...result, scoredOn: result.checkedAt.slice(0, 10) };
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
          {open ? "Hide" : trend.latest ? "View details" : "Score this profile"}
        </button>
        {open && trend.latest ? (
          <button
            type="button"
            className="o-btn o-btn-quiet o-sm"
            disabled={card.isFetching}
            onClick={() => {
              setFresh(true);
              void card.refetch();
            }}
          >
            Score again
          </button>
        ) : null}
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
        <p className="o-hint">Scored on {card.data.scoredOn}.</p>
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
