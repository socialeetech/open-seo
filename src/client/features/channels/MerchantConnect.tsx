import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import {
  startGoogleLink,
  useGoogleLinkPending,
} from "@/client/features/integrations/startGoogleLink";
import { GoogleLinkErrorAlert } from "@/client/features/integrations/GoogleLinkErrorAlert";
import {
  connectMerchant,
  disconnectMerchant,
  getMerchantStatus,
  syncMerchant,
} from "@/serverFunctions/merchant";
import { channelsQuery } from "./channelsQuery";

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-IN") : "not yet";

/** Reads Google Merchant Center on its own, so its numbers fill in each day. */
export function MerchantConnect({ projectId }: { projectId: string }) {
  const client = useQueryClient();
  const linkPending = useGoogleLinkPending();
  const [merchantId, setMerchantId] = useState("");
  const statusKey = ["merchantStatus", projectId] as const;
  const query = useQuery({
    queryKey: statusKey,
    queryFn: () => getMerchantStatus({ data: { projectId } }),
  });
  const refresh = () => {
    void client.invalidateQueries({ queryKey: statusKey });
    void client.invalidateQueries({
      queryKey: channelsQuery(projectId).queryKey,
    });
  };
  const connect = useMutation({
    mutationFn: () =>
      connectMerchant({ data: { projectId, merchantId: merchantId.trim() } }),
    onSuccess: (result) => {
      if (result.ok) toast.success("Merchant Center connected and read.");
      else toast.error(result.message);
      refresh();
    },
    onError: (error) => {
      toast.error(getStandardErrorMessage(error));
      refresh();
    },
  });
  const sync = useMutation({
    mutationFn: () => syncMerchant({ data: { projectId } }),
    onSuccess: () => {
      toast.success("Merchant Center read again.");
      refresh();
    },
    onError: (error) => {
      toast.error(getStandardErrorMessage(error));
      refresh();
    },
  });
  const disconnect = useMutation({
    mutationFn: () => disconnectMerchant({ data: { projectId } }),
    onSuccess: refresh,
    onError: (error) => toast.error(getStandardErrorMessage(error)),
  });

  const status = query.data;
  if (!status) return null;

  return (
    <div className="grid gap-2 rounded border border-[var(--o-line)] p-3">
      <p className="font-medium">Read it automatically</p>
      <GoogleLinkErrorAlert provider="gmc" />
      {status.connected ? (
        <>
          <p>
            Connected to Merchant Center {status.merchantId}
            {status.displayName ? ` (${status.displayName})` : ""}
            {status.connectedByEmail ? ` as ${status.connectedByEmail}` : ""}.
            Last read {when(status.lastSyncedAt)}. Read again each day.
          </p>
          {status.lastError ? (
            <p className="o-hint text-[#b45309]">{status.lastError}</p>
          ) : null}
          <div className="flex gap-2">
            <button
              type="button"
              className="o-btn"
              disabled={sync.isPending}
              onClick={() => sync.mutate()}
            >
              {sync.isPending ? "Reading..." : "Read now"}
            </button>
            <button
              type="button"
              className="o-btn"
              disabled={disconnect.isPending}
              onClick={() => disconnect.mutate()}
            >
              Disconnect
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="o-hint">
            Sign in with a Google account that is a user on the Merchant Center
            account, then enter its number. OpenSEO reads product status and
            clicks. It changes nothing in Merchant Center.
          </p>
          {status.configured ? null : (
            <p className="o-hint">
              Google sign-in isn't set up on this deployment yet.
            </p>
          )}
          {status.hasGrant ? (
            <form
              className="flex flex-wrap items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                connect.mutate();
              }}
            >
              <input
                className="o-input"
                inputMode="numeric"
                placeholder="Merchant Center ID, like 290165813"
                value={merchantId}
                onChange={(event) => setMerchantId(event.target.value)}
              />
              <button
                type="submit"
                className="o-btn o-btn-primary"
                disabled={connect.isPending || merchantId.trim() === ""}
              >
                {connect.isPending ? "Connecting..." : "Connect"}
              </button>
            </form>
          ) : null}
          <div>
            <button
              type="button"
              className="o-btn"
              disabled={!status.configured || linkPending}
              onClick={() =>
                void startGoogleLink(
                  "gmc",
                  `${window.location.pathname}${window.location.search}`,
                )
              }
            >
              {status.hasGrant
                ? "Sign in with a different Google account"
                : "Sign in with Google"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
