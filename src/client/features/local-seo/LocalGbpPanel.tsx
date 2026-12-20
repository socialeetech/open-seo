import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Panel, PanelHead, Spinner } from "@/client/components/optic";
import { GoogleLinkErrorAlert } from "@/client/features/integrations/GoogleLinkErrorAlert";
import {
  startGoogleLink,
  useGoogleLinkPending,
} from "@/client/features/integrations/startGoogleLink";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import {
  getGbpStatus,
  linkGbpLocation,
  setGbpExtraLocations,
  unlinkGbpLocation,
} from "@/serverFunctions/gbp";
import { GoogleExtraPicker } from "@/client/features/integrations/GoogleExtraPicker";
import { GbpOverview } from "./GbpOverview";
import {
  GbpExtras,
  MAX_EXTRA_PROFILES,
  toExtraLocations,
  useProfileOptions,
} from "./GbpExtras";

type Status = Awaited<ReturnType<typeof getGbpStatus>>;

const SETUP_STEPS = [
  "In Google Cloud, enable the Business Profile APIs: Account Management, Business Information and Performance.",
  "Ask Google for Business Profile API access for that Cloud project. Until it's approved every call is refused with a quota of zero.",
  "Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to the deploy, then connect here with the Google account that manages the profile.",
];

/** Google Business Profile for one tracked business: connect, pick the
 *  location, then insights, the profile review and posting. */
export function LocalGbpPanel({
  projectId,
  trackerId,
  title,
}: {
  projectId: string;
  trackerId: string;
  title: string;
}) {
  const status = useQuery({
    queryKey: ["localSeo", projectId, "gbp", trackerId, "status"],
    queryFn: () => getGbpStatus({ data: { projectId, trackerId } }),
  });
  return (
    <Panel labelledBy="gbp-head">
      <PanelHead id="gbp-head" title="Google Business Profile" />
      {status.isPending ? (
        <p className="o-hint">Checking the connection...</p>
      ) : null}
      {status.isError ? (
        <p className="o-hint">{getStandardErrorMessage(status.error)}</p>
      ) : null}
      {status.data ? (
        <Body
          status={status.data}
          projectId={projectId}
          trackerId={trackerId}
          title={title}
        />
      ) : null}
    </Panel>
  );
}

function Body({
  status,
  projectId,
  trackerId,
  title,
}: {
  status: Status;
  projectId: string;
  trackerId: string;
  title: string;
}) {
  const client = useQueryClient();
  const refresh = () =>
    client.invalidateQueries({
      queryKey: ["localSeo", projectId, "gbp", trackerId],
    });
  const unlink = useMutation({
    mutationFn: () => unlinkGbpLocation({ data: { projectId, trackerId } }),
    onSuccess: () => void refresh(),
    onError: (error) => toast.error(getStandardErrorMessage(error)),
  });
  if (status.link) {
    return (
      <>
        <div className="mb-2 flex flex-wrap items-center gap-2 text-[13px]">
          <span>
            Linked to <b>{status.link.title}</b>
          </span>
          <button
            type="button"
            className="o-btn o-btn-quiet o-sm"
            disabled={unlink.isPending}
            onClick={() => unlink.mutate()}
          >
            Unlink
          </button>
        </div>
        <GbpExtras
          projectId={projectId}
          trackerId={trackerId}
          extras={status.extras}
          takenElsewhere={status.takenElsewhere}
          linkedLocation={status.link.locationName}
        />
        <GbpOverview projectId={projectId} trackerId={trackerId} />
      </>
    );
  }
  if (!status.connected) {
    return <Connect status={status} />;
  }
  return (
    <Picker
      projectId={projectId}
      trackerId={trackerId}
      title={title}
      takenElsewhere={status.takenElsewhere}
      extras={status.extras}
      onLinked={() => void refresh()}
    />
  );
}

function Connect({ status }: { status: Status }) {
  const pending = useGoogleLinkPending();
  return (
    <div className="grid gap-2 text-[13px]">
      <GoogleLinkErrorAlert provider="gbp" />
      <p>
        Connect the Google account that manages this business to see how many
        people found the profile, what they searched, how many called or asked
        for directions, and to review the profile and publish posts from here.
        This is Google's own free API, so nothing is billed.
      </p>
      {status.configured ? null : (
        <p className="o-hint">
          Google sign-in isn't set up on this deployment yet.
        </p>
      )}
      <ol className="list-decimal pl-5 text-[var(--o-ink-2)]">
        {SETUP_STEPS.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <div>
        <button
          type="button"
          className="o-btn o-btn-primary"
          disabled={!status.configured || pending}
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
  );
}

function Picker({
  projectId,
  trackerId,
  title,
  takenElsewhere,
  extras,
  onLinked,
}: {
  projectId: string;
  trackerId: string;
  title: string;
  takenElsewhere: string[];
  extras: { accountName: string; locationName: string; title: string }[];
  onLinked: () => void;
}) {
  const { locations, rows } = useProfileOptions(
    projectId,
    trackerId,
    takenElsewhere,
  );
  const [choice, setChoice] = useState("");
  const [extraDraft, setExtraDraft] = useState<string[] | null>(null);
  useEffect(() => {
    if (choice || rows.length === 0) return;
    const wanted = title.toLowerCase();
    const match =
      rows.find((r) => r.location.title.toLowerCase() === wanted) ?? rows[0];
    setChoice(`${match.accountName}|${match.location.name}`);
  }, [rows, choice, title]);
  const chosenExtras = (
    extraDraft ?? extras.map((x) => `${x.accountName}|${x.locationName}`)
  ).filter((key) => key !== choice);
  const link = useMutation({
    mutationFn: async () => {
      const [accountName, locationName] = choice.split("|");
      await linkGbpLocation({
        data: { projectId, trackerId, accountName, locationName },
      });
      if (chosenExtras.length > 0 || extras.length > 0)
        await setGbpExtraLocations({
          data: { projectId, locations: toExtraLocations(chosenExtras) },
        });
    },
    onSuccess: onLinked,
    onError: (error) => toast.error(getStandardErrorMessage(error)),
  });
  if (locations.isPending)
    return (
      <p className="o-hint">
        <Spinner size="xs" /> Loading your locations...
      </p>
    );
  if (locations.isError)
    return <p className="o-hint">{getStandardErrorMessage(locations.error)}</p>;
  if (rows.length === 0)
    return (
      <p className="o-hint">
        This Google account doesn't manage any Business Profile locations.
      </p>
    );
  const extraOptions = rows
    .filter(
      (r) =>
        !takenElsewhere.includes(r.location.name) &&
        `${r.accountName}|${r.location.name}` !== choice,
    )
    .map((r) => ({
      key: `${r.accountName}|${r.location.name}`,
      group: r.accountLabel,
      name: r.location.title,
      detail: r.location.address ?? undefined,
    }));
  return (
    <div className="grid gap-3 text-[13px]">
      <p>Pick the Google location that is this business.</p>
      <select
        className="o-input min-w-[260px]"
        value={choice}
        onChange={(event) => setChoice(event.target.value)}
        aria-label="Google Business Profile location"
      >
        {rows
          .filter((r) => !takenElsewhere.includes(r.location.name))
          .map((r) => (
            <option
              key={`${r.accountName}|${r.location.name}`}
              value={`${r.accountName}|${r.location.name}`}
            >
              {r.location.title}
              {r.location.address ? ` - ${r.location.address}` : ""}
            </option>
          ))}
      </select>
      <GoogleExtraPicker
        title="Count other profiles too"
        hint="Added to the combined profile numbers and the dashboard's month on month. Insights and posting stay with the one above."
        options={extraOptions}
        chosen={chosenExtras}
        onChange={setExtraDraft}
        max={MAX_EXTRA_PROFILES}
      />
      <div>
        <button
          type="button"
          className="o-btn o-btn-primary"
          disabled={!choice || link.isPending}
          onClick={() => link.mutate()}
        >
          {link.isPending ? <Spinner size="xs" /> : null}
          Link
        </button>
      </div>
    </div>
  );
}
