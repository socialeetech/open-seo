import { useQuery } from "@tanstack/react-query";
import { sort } from "remeda";
import { WarningIcon } from "@phosphor-icons/react";
import {
  PageFrame,
  PageHead,
  Panel,
  SectionMessage,
} from "@/client/components/optic";
import { ChannelCard } from "@/client/features/channels/ChannelCard";
import { channelsQuery } from "@/client/features/channels/channelsQuery";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { CHANNEL_BY_ID, type ChannelId } from "@/shared/channels/channels";
import { BingConnect } from "./BingConnect";
import { FeedTrend } from "./FeedTrend";

const COPY: Record<
  "google_merchant" | "bing_merchant",
  { title: string; description: string }
> = {
  google_merchant: {
    title: "Google Merchant Center",
    description:
      "The product feed behind Google's Shopping tab, free listings, Images and Lens. Connect it once and the numbers fill in by themselves.",
  },
  bing_merchant: {
    title: "Bing Merchant Center",
    description:
      "The same for Bing Shopping and Copilot. Add the store's numbers each month from Microsoft Advertising, Merchant Center, Overview.",
  },
};

/** One feed: connection or numbers, how to improve it, and its months. */
export function FeedPage({
  projectId,
  channel,
}: {
  projectId: string;
  channel: ChannelId & ("google_merchant" | "bing_merchant");
}) {
  const query = useQuery(channelsQuery(projectId));
  const data = query.data;
  const info = CHANNEL_BY_ID.get(channel);
  return (
    <PageFrame
      head={
        <PageHead
          title={COPY[channel].title}
          description={COPY[channel].description}
        />
      }
    >
      <div className="grid gap-4">
        {query.isError ? (
          <Panel>
            <SectionMessage
              icon={WarningIcon}
              tone="warn"
              title="Couldn't load the numbers"
            >
              {getStandardErrorMessage(query.error)}
            </SectionMessage>
          </Panel>
        ) : null}
        {!data && !query.isError ? <p className="o-hint">Loading...</p> : null}
        {data && info ? (
          <>
            {channel === "bing_merchant" ? (
              <BingConnect projectId={projectId} />
            ) : null}
            <FeedTrend channel={channel} entries={data.entries} />
            <ChannelCard
              projectId={projectId}
              channel={info}
              profile={data.profiles.find((p) => p.channel === channel) ?? null}
              entries={sort(
                data.entries.filter((e) => e.channel === channel),
                (a, b) => b.month.localeCompare(a.month),
              )}
              month={data.month}
            />
          </>
        ) : null}
      </div>
    </PageFrame>
  );
}
