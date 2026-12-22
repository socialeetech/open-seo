import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Btn, Panel, PanelHead } from "@/client/components/optic";
import { channelsQuery } from "@/client/features/channels/channelsQuery";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import {
  disconnectBing,
  getBingStatus,
  startBingLink,
  syncBing,
} from "@/serverFunctions/bingMerchant";
import { num } from "./format";

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-IN") : "not yet";

/** Reads Bing Merchant Center on its own, so its product counts fill in daily. */
export function BingConnect({ projectId }: { projectId: string }) {
  const client = useQueryClient();
  const [address, setAddress] = useState("");
  const statusKey = ["bingStatus", projectId] as const;
  const query = useQuery({
    queryKey: statusKey,
    queryFn: () => getBingStatus({ data: { projectId } }),
  });
  const refresh = () => {
    void client.invalidateQueries({ queryKey: statusKey });
    void client.invalidateQueries({
      queryKey: channelsQuery(projectId).queryKey,
    });
  };
  // Microsoft sends the person back here with the result in the address.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const result = params.get("bing");
    if (!result) return;
    if (result === "connected")
      toast.success("Bing Merchant Center connected.");
    else toast.error(params.get("reason") ?? "Bing could not be connected.");
    window.history.replaceState(null, "", window.location.pathname);
    void client.invalidateQueries({ queryKey: ["bingStatus", projectId] });
    void client.invalidateQueries({
      queryKey: channelsQuery(projectId).queryKey,
    });
  }, [client, projectId]);

  const start = useMutation({
    mutationFn: () => startBingLink({ data: { projectId, address } }),
    onSuccess: (result) => {
      if (result.ok) window.location.assign(result.url);
      else toast.error(result.message);
    },
    onError: (error) => toast.error(getStandardErrorMessage(error)),
  });
  const sync = useMutation({
    mutationFn: () => syncBing({ data: { projectId } }),
    onSuccess: (result) => {
      if (result.ok) toast.success("Bing Merchant Center read again.");
      else toast.error(result.message);
      refresh();
    },
    onError: (error) => {
      toast.error(getStandardErrorMessage(error));
      refresh();
    },
  });
  const disconnect = useMutation({
    mutationFn: () => disconnectBing({ data: { projectId } }),
    onSuccess: refresh,
    onError: (error) => toast.error(getStandardErrorMessage(error)),
  });

  const status = query.data;
  if (!status) return null;
  return (
    <Panel>
      <PanelHead
        title="Read Bing automatically"
        count={status.connected ? "Connected" : "Not connected"}
      />
      {!status.hasDeveloperToken ? (
        <p className="o-hint">
          The Bing developer token isn't set on the server yet. Add it as the
          secret BING_ADS_DEVELOPER_TOKEN (a GitHub Actions secret, then
          deploy), and the connect button will work.
        </p>
      ) : null}
      {status.connected ? (
        <div className="grid gap-2 text-[13px]">
          <p>
            Store {status.storeId}: {num(status.approved)} approved,{" "}
            {num(status.pending)} pending, {num(status.expiring)} expiring,{" "}
            {num(status.rejected)} rejected. Last read{" "}
            {when(status.lastSyncedAt)}.
          </p>
          {status.lastError ? (
            <p className="text-[#dc2626]">{status.lastError}</p>
          ) : null}
          <div className="flex gap-2">
            <Btn onClick={() => sync.mutate()} disabled={sync.isPending}>
              {sync.isPending ? "Reading..." : "Read now"}
            </Btn>
            <Btn
              onClick={() => disconnect.mutate()}
              disabled={disconnect.isPending}
            >
              Disconnect
            </Btn>
          </div>
        </div>
      ) : (
        <div className="grid gap-2 text-[13px]">
          <p className="text-[var(--o-ink-2)]">
            Open the store in Microsoft Advertising, Merchant Center, and paste
            the page address here (or the store number). Then sign in with the
            Microsoft account that has access to the store.
          </p>
          <input
            className="w-full rounded border border-[var(--o-line)] px-2 py-1.5"
            aria-label="Merchant Center page address or store number"
            placeholder="https://ui.ads.microsoft.com/campaign/vnext/merchantcenter/overview?...storeId=..."
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
          <div>
            <Btn
              onClick={() => start.mutate()}
              disabled={
                start.isPending ||
                address.trim() === "" ||
                !status.hasDeveloperToken
              }
            >
              Connect with Microsoft
            </Btn>
          </div>
        </div>
      )}
    </Panel>
  );
}
