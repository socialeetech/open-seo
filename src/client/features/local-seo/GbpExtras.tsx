import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Spinner } from "@/client/components/optic";
import {
  GoogleExtraPicker,
  type ExtraOption,
} from "@/client/features/integrations/GoogleExtraPicker";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { listGbpLocations, setGbpExtraLocations } from "@/serverFunctions/gbp";
import { NameSummary } from "./NameSummary";

export const MAX_EXTRA_PROFILES = 300;

type Row = Awaited<ReturnType<typeof listGbpLocations>>[number];
export type ExtraLocation = { accountName: string; locationName: string };

const keyOf = (row: { accountName: string; locationName: string }) =>
  `${row.accountName}|${row.locationName}`;

/** The checklist of locations to count beside the linked one. `skip` holds the
 *  locations that are already linked to a tracker. */
export function useProfileOptions(
  projectId: string,
  trackerId: string,
  skip: string[],
  enabled = true,
) {
  const locations = useQuery({
    queryKey: ["localSeo", projectId, "gbp", trackerId, "locations"],
    queryFn: () => listGbpLocations({ data: { projectId, trackerId } }),
    retry: false,
    enabled,
  });
  const rows: Row[] = useMemo(() => locations.data ?? [], [locations.data]);
  const options: ExtraOption[] = rows
    .filter((r) => !skip.includes(r.location.name))
    .map((r) => ({
      key: keyOf({ accountName: r.accountName, locationName: r.location.name }),
      group: r.accountLabel,
      name: r.location.title,
      detail: r.location.address ?? undefined,
    }));
  return { locations, rows, options };
}

export function toExtraLocations(keys: string[]): ExtraLocation[] {
  return keys.map((key) => {
    const [accountName = "", locationName = ""] = key.split("|");
    return { accountName, locationName };
  });
}

/** After a profile is linked: what else the project's totals count, and a way
 *  to change it. */
export function GbpExtras({
  projectId,
  trackerId,
  extras,
  takenElsewhere,
  linkedLocation,
}: {
  projectId: string;
  trackerId: string;
  extras: { accountName: string; locationName: string; title: string }[];
  takenElsewhere: string[];
  linkedLocation: string;
}) {
  const client = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<string[] | null>(null);
  const { locations, options } = useProfileOptions(
    projectId,
    trackerId,
    [...takenElsewhere, linkedLocation],
    editing,
  );
  const saved = extras.map(keyOf);
  const chosen = draft ?? saved;
  const save = useMutation({
    mutationFn: () =>
      setGbpExtraLocations({
        data: { projectId, locations: toExtraLocations(chosen) },
      }),
    onSuccess: () => {
      toast.success("Profiles saved");
      setEditing(false);
      setDraft(null);
      void client.invalidateQueries({ queryKey: ["localSeo", projectId] });
      void client.invalidateQueries({
        queryKey: ["dashMonthlyOther", projectId],
      });
    },
    onError: (error) => toast.error(getStandardErrorMessage(error)),
  });
  return (
    <div className="mb-3 grid gap-2 text-[13px]">
      {extras.length > 0 ? (
        <NameSummary
          label="Also counted in the totals:"
          names={extras.map((x) => x.title)}
        />
      ) : null}
      {editing ? (
        locations.isPending ? (
          <p className="o-hint">
            <Spinner size="xs" /> Loading your locations...
          </p>
        ) : locations.isError ? (
          <p className="o-hint">{getStandardErrorMessage(locations.error)}</p>
        ) : (
          <>
            <GoogleExtraPicker
              title="Count these profiles too"
              hint="Added to the combined profile numbers and the dashboard's month on month."
              options={options}
              chosen={chosen}
              onChange={setDraft}
              max={MAX_EXTRA_PROFILES}
            />
            <div className="flex gap-2">
              <button
                type="button"
                className="o-btn o-btn-primary o-sm"
                disabled={save.isPending}
                onClick={() => save.mutate()}
              >
                {save.isPending ? <Spinner size="xs" /> : null}
                Save profiles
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
          </>
        )
      ) : (
        <div>
          <button
            type="button"
            className="o-btn o-btn-quiet o-sm"
            onClick={() => setEditing(true)}
          >
            {extras.length > 0 ? "Change other profiles" : "Add other profiles"}
          </button>
        </div>
      )}
    </div>
  );
}
