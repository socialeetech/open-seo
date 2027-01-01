import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Panel, PanelHead, Spinner } from "@/client/components/optic";
import { googleHealthQuery } from "@/client/features/dashboard/insightsQueries";
import { GoogleLinkErrorAlert } from "@/client/features/integrations/GoogleLinkErrorAlert";
import {
  GoogleExtraPicker,
  type ExtraOption,
} from "@/client/features/integrations/GoogleExtraPicker";
import {
  startGoogleLink,
  useGoogleLinkPending,
} from "@/client/features/integrations/startGoogleLink";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import {
  getGbpProjectStatus,
  listGbpProjectLocations,
  setGbpExtraLocations,
} from "@/serverFunctions/gbp";
import { MAX_EXTRA_PROFILES, toExtraLocations } from "./GbpExtras";
import { GbpScoreSchedule } from "./GbpScoreSchedule";
import { NameSummary } from "./NameSummary";
import { scoreProfilesKey } from "./GbpScorecards";

const keyOf = (row: { accountName: string; locationName: string }) =>
  `${row.accountName}|${row.locationName}`;

/** Link Business Profiles in one step: connect Google, tick the profiles. No
 *  tracked business is needed first. Linked this way a profile gets its
 *  scorecard and counts in the dashboard; add a business later for the map grid. */
export function GbpQuickLink({ projectId }: { projectId: string }) {
  const client = useQueryClient();
  const pending = useGoogleLinkPending();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<string[] | null>(null);
  const status = useQuery({
    queryKey: ["localSeo", projectId, "gbp", "project-status"],
    queryFn: () => getGbpProjectStatus({ data: { projectId } }),
    retry: false,
  });
  const locations = useQuery({
    queryKey: ["localSeo", projectId, "gbp", "project-locations"],
    queryFn: () => listGbpProjectLocations({ data: { projectId } }),
    enabled: editing,
    retry: false,
  });
  const save = useMutation({
    mutationFn: (keys: string[]) =>
      setGbpExtraLocations({
        data: { projectId, locations: toExtraLocations(keys) },
      }),
    onSuccess: () => {
      toast.success("Profiles linked");
      setEditing(false);
      setDraft(null);
      void client.invalidateQueries({ queryKey: ["localSeo", projectId] });
      void client.invalidateQueries({ queryKey: scoreProfilesKey(projectId) });
      void client.invalidateQueries({ queryKey: ["localTotals", projectId] });
      void client.invalidateQueries({
        queryKey: ["dashMonthlyOther", projectId],
      });
    },
    onError: (error) => toast.error(getStandardErrorMessage(error)),
  });
  const health = useQuery(googleHealthQuery(projectId));
  const needsReconnect = health.data?.businessProfile === "reconnect";
  const data = status.data;
  if (!data) {
    return status.isError ? (
      <Panel labelledBy="gbq-head">
        <PanelHead id="gbq-head" title="Google Business Profile" />
        <p className="o-hint">{getStandardErrorMessage(status.error)}</p>
      </Panel>
    ) : (
      // Holds the connect card's place, so the cards below don't jump.
      <Panel labelledBy="gbq-head">
        <PanelHead id="gbq-head" title="Google Business Profile" />
        <div className="min-h-[100px] sm:min-h-[60px]" aria-hidden />
      </Panel>
    );
  }
  const taken = new Set(data.linked.map((l) => l.locationName));
  const options: ExtraOption[] = (locations.data ?? [])
    .filter((r) => !taken.has(r.location.name))
    .map((r) => ({
      key: keyOf({ accountName: r.accountName, locationName: r.location.name }),
      group: r.accountLabel,
      name: r.location.title,
      detail: r.location.address ?? undefined,
    }));
  const saved = data.extras.map(keyOf);
  const chosen = draft ?? saved;
  const names = [...data.linked, ...data.extras].map((p) => p.title);
  return (
    <Panel labelledBy="gbq-head">
      <PanelHead id="gbq-head" title="Google Business Profile" />
      <GoogleLinkErrorAlert provider="gbp" />
      {needsReconnect ? (
        <div className="mb-2 grid gap-2 text-[13px]" role="alert">
          <p>
            <strong>Google ended this sign-in.</strong> Profile data has stopped
            coming in until you reconnect. It can happen when the Google Cloud
            app is still in Testing mode (sign-ins end after 7 days), or when
            access was removed in the Google account.
          </p>
          <div>
            <button
              type="button"
              className="o-btn o-btn-primary o-sm"
              disabled={!data.configured || pending}
              onClick={() =>
                void startGoogleLink(
                  "gbp",
                  `${window.location.pathname}${window.location.search}`,
                )
              }
            >
              Reconnect Google Business Profile
            </button>
          </div>
        </div>
      ) : null}
      {names.length > 0 ? (
        <div className="mb-2 text-[13px]">
          <NameSummary label="Linked:" names={names} />
        </div>
      ) : null}
      {data.connected ? <GbpScoreSchedule projectId={projectId} /> : null}
      {!data.connected ? (
        <div className="grid gap-2 text-[13px]">
          <p>
            Connect the Google account that manages your profiles, then tick the
            ones for this project. You don't need to add a business first.
          </p>
          <div>
            <button
              type="button"
              className="o-btn o-btn-primary"
              disabled={!data.configured || pending}
              onClick={() =>
                void startGoogleLink(
                  "gbp",
                  `${window.location.pathname}${window.location.search}`,
                )
              }
            >
              Connect Google Business Profile
            </button>
          </div>
        </div>
      ) : editing ? (
        locations.isPending ? (
          <p className="o-hint">
            <Spinner size="xs" /> Loading your locations...
          </p>
        ) : locations.isError ? (
          <p className="o-hint">{getStandardErrorMessage(locations.error)}</p>
        ) : (
          <div className="grid gap-2 text-[13px]">
            <GoogleExtraPicker
              title="Profiles for this project"
              hint="Each gets a scorecard and counts in the dashboard and month on month."
              options={options}
              chosen={chosen}
              onChange={setDraft}
              max={MAX_EXTRA_PROFILES}
            />
            {options.length === 0 ? (
              <p className="o-hint">
                No more profiles to add from this Google account.
              </p>
            ) : null}
            <div className="flex gap-2">
              <button
                type="button"
                className="o-btn o-btn-primary o-sm"
                disabled={save.isPending}
                onClick={() => save.mutate(chosen)}
              >
                {save.isPending ? <Spinner size="xs" /> : null}
                Link {chosen.length} profile{chosen.length === 1 ? "" : "s"}
              </button>
              <button
                type="button"
                className="o-btn o-btn-quiet o-sm"
                disabled={save.isPending}
                onClick={() => {
                  setEditing(false);
                  setDraft(null);
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        )
      ) : (
        <div className="grid gap-2 text-[13px]">
          <p className="o-hint">
            Profiles linked here get a scorecard and count in the dashboard. To
            see rankings on the map or post from here, add the business below
            and link it.
          </p>
          <div>
            <button
              type="button"
              className="o-btn o-btn-secondary o-sm"
              onClick={() => setEditing(true)}
            >
              {data.extras.length > 0 ? "Change profiles" : "Pick profiles"}
            </button>
          </div>
        </div>
      )}
    </Panel>
  );
}
