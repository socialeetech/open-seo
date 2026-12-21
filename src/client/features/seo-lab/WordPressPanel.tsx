import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Btn, Panel, PanelHead } from "@/client/components/optic";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import {
  connectWordpress,
  disconnectWordpress,
  syncWordpress,
} from "@/serverFunctions/seoLab";
import { wordpressStatusQuery } from "./seoLabQueries";

const STALE_AFTER_MS = 6 * 60 * 60 * 1000;

/** Logs edits from a WordPress site into the change log, with what changed.
 *  Reads the site's public REST API: no password, published content only. */
export function WordPressPanel({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const status = useQuery(wordpressStatusQuery(projectId));
  const [siteUrl, setSiteUrl] = useState("");
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["seoLab"] });

  const report = (result: {
    baseline: boolean;
    pagesRead: number;
    changesLogged: number;
    capped: boolean;
    unread: number;
    indexnow: string | null;
  }) => {
    if (result.baseline) {
      toast.success(
        `Read ${result.pagesRead} pages as the starting point. Edits from now on are logged.`,
      );
    } else if (result.changesLogged > 0) {
      toast.success(`Logged ${result.changesLogged} edits from your website.`);
    }
    if (result.indexnow) toast.message(result.indexnow);
    if (result.unread > 0) {
      toast.message(
        `${result.unread} more pages are still to read. They're read in the background, a few at a time.`,
      );
    } else if (result.capped) {
      toast.message(
        "The site is large: only the most recently edited pages were read this time.",
      );
    }
  };

  const connect = useMutation({
    mutationFn: () => connectWordpress({ data: { projectId, siteUrl } }),
    onSuccess: async (result) => {
      setSiteUrl("");
      report(result);
      await refresh();
    },
    onError: async (error) => {
      toast.error(getStandardErrorMessage(error));
      await refresh();
    },
  });
  const sync = useMutation({
    mutationFn: () => syncWordpress({ data: { projectId } }),
    onSuccess: async (result) => {
      report(result);
      await refresh();
    },
    onError: async (error) => {
      toast.error(getStandardErrorMessage(error));
      await refresh();
    },
  });
  const disconnect = useMutation({
    mutationFn: () => disconnectWordpress({ data: { projectId } }),
    onSuccess: refresh,
    onError: (error) => toast.error(getStandardErrorMessage(error)),
  });

  // Catch up when the screen opens and the last read is old: no button needed.
  const autoSynced = useRef(false);
  useEffect(() => {
    const data = status.data;
    if (!data || autoSynced.current || sync.isPending) return;
    const last = data.lastSyncedAt ? Date.parse(data.lastSyncedAt) : 0;
    if (Date.now() - last > STALE_AFTER_MS) {
      autoSynced.current = true;
      sync.mutate();
    }
  }, [status.data, sync]);

  return (
    <Panel labelledBy="lab-wordpress">
      <PanelHead id="lab-wordpress" title="Website edits, logged for you" />
      {status.data ? (
        <div className="grid gap-2 text-[13px]">
          <p>
            Watching <strong>{status.data.siteUrl}</strong> (
            {status.data.pagesTracked} pages tracked
            {status.data.unreadPages > 0
              ? `, ${status.data.unreadPages} still to read`
              : ""}
            ).{" "}
            {status.data.lastSyncedAt
              ? `Last read ${status.data.lastSyncedAt.slice(0, 16).replace("T", " ")} UTC.`
              : "Not read yet."}
          </p>
          {status.data.lastError ? (
            <p role="alert">{status.data.lastError}</p>
          ) : null}
          <p className="o-hint">
            Posts, pages and products are checked each time you open this screen
            and once a day. Each edit is logged with what moved: title, SEO
            title, meta description or body length. Plugin, theme and setting
            changes aren&apos;t visible to this, so log those by hand below.
          </p>
          <div className="flex flex-wrap gap-2">
            <Btn
              variant="secondary"
              pending={sync.isPending}
              onClick={() => sync.mutate()}
            >
              Check now
            </Btn>
            <Btn
              variant="quiet"
              pending={disconnect.isPending}
              onClick={() => disconnect.mutate()}
            >
              Disconnect
            </Btn>
          </div>
        </div>
      ) : (
        <form
          className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            connect.mutate();
          }}
        >
          <label className="grid gap-1 text-[12px]">
            Website address
            <input
              className="o-input"
              placeholder="https://ecommerce.socialee.in"
              value={siteUrl}
              onChange={(e) => setSiteUrl(e.target.value)}
              required
            />
          </label>
          <Btn type="submit" variant="primary" pending={connect.isPending}>
            Connect and read
          </Btn>
          <p className="o-hint sm:col-span-2">
            Reads the site&apos;s public pages (and WordPress&apos;s public API
            when it has one), so no password is needed. Works with WordPress,
            Shopify and most other sites. The first read takes a snapshot; edits
            after that are logged automatically.
          </p>
        </form>
      )}
    </Panel>
  );
}
