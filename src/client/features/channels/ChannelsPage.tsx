import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { WarningIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import {
  PageFrame,
  PageHead,
  Panel,
  PanelHead,
  SectionMessage,
} from "@/client/components/optic";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import {
  CHANNELS,
  CHANNEL_BY_ID,
  STATUS_LABEL,
  changeOf,
  nextSteps,
  previousMonth,
  type Channel,
  type ChannelId,
  type Entry,
  type Profile,
} from "@/shared/channels/channels";
import { ChannelCard } from "./ChannelCard";
import { channelsQuery, monthLabel } from "./channelsQuery";

const n = (value: number | null | undefined) =>
  value === null || value === undefined ? "-" : value.toLocaleString("en-IN");

function Change({ pct }: { pct: number | null }) {
  if (pct === null) return <span className="text-[var(--o-ink-2)]">-</span>;
  const tone =
    pct > 0
      ? "text-[#15803d]"
      : pct < 0
        ? "text-[#dc2626]"
        : "text-[var(--o-ink-2)]";
  return (
    <span className={tone}>
      {pct > 0 ? "+" : ""}
      {pct}%
    </span>
  );
}

/** Free visits from places other than Google's web results, and what to do. */
export function ChannelsPage({ projectId }: { projectId: string }) {
  const query = useQuery(channelsQuery(projectId));
  const [open, setOpen] = useState<ChannelId | null>(null);
  const data = query.data;
  const last = data ? previousMonth(data.month) : null;
  const next = data ? nextSteps(data).slice(0, 6) : [];
  const profileOf = (channel: Channel): Profile | null =>
    data?.profiles.find((p) => p.channel === channel.id) ?? null;
  const entriesOf = (channel: Channel): Entry[] =>
    (data?.entries ?? [])
      .filter((e) => e.channel === channel.id)
      .sort((a, b) => b.month.localeCompare(a.month));
  const lastClicks = (data?.entries ?? []).reduce(
    (sum, e) => (e.month === last ? sum + (e.clicks ?? 0) : sum),
    0,
  );

  return (
    <PageFrame
      head={
        <PageHead
          title="Other channels"
          description="Free places beyond Google's web results: product feeds, video, images, Discover, maps and marketplaces. Keep each one's status and monthly numbers here, and see what to do next. Bing Places lives in Local intelligence, under Citations."
        />
      }
    >
      <div className="grid gap-4">
        {query.isError ? (
          <Panel>
            <SectionMessage
              icon={WarningIcon}
              tone="warn"
              title="Couldn't load the channels"
            >
              {getStandardErrorMessage(query.error)}
            </SectionMessage>
          </Panel>
        ) : null}
        {!data && !query.isError ? <p className="o-hint">Loading...</p> : null}
        {data ? (
          <>
            <Panel>
              <PanelHead title="What to do next" count={next.length} />
              {next.length === 0 ? (
                <p className="text-[13px]">
                  Nothing urgent. Keep adding last month's numbers once a month.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--o-line)]">
                  {next.map((step) => (
                    <li key={step.key} className="py-2 text-[13px]">
                      <button
                        type="button"
                        className="text-left"
                        onClick={() => setOpen(step.channel)}
                      >
                        <span className="font-medium">{step.title}</span>
                        <span className="block text-[var(--o-ink-2)]">
                          {step.detail}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="o-hint mt-2">
                Visits from Google web search aren't here. See the Dashboard for
                those. Local listings such as Bing Places are in{" "}
                <Link
                  to="/p/$projectId/local-intel"
                  params={{ projectId }}
                  search={{ tab: "citations" }}
                  className="underline"
                >
                  Local intelligence
                </Link>
                .
              </p>
            </Panel>
            <Panel>
              <PanelHead
                title={`Last month, ${last ? monthLabel(last) : ""}`}
                count={`${n(lastClicks)} clicks in total`}
              />
              <div className="overflow-x-auto">
                <table className="w-full text-[13px]">
                  <thead>
                    <tr className="text-left text-[12px] text-[var(--o-ink-2)]">
                      <th className="py-1 pr-3 font-normal">Channel</th>
                      <th className="py-1 pr-3 font-normal">Status</th>
                      <th className="py-1 pr-3 font-normal">Views</th>
                      <th className="py-1 pr-3 font-normal">Clicks</th>
                      <th className="py-1 pr-3 font-normal">vs month before</th>
                      <th className="py-1 pr-3 font-normal">Items</th>
                      <th className="py-1 pr-3 font-normal">With issues</th>
                    </tr>
                  </thead>
                  <tbody>
                    {CHANNELS.map((channel) => {
                      const entry = last
                        ? entriesOf(channel).find((e) => e.month === last)
                        : undefined;
                      const profile = profileOf(channel);
                      return (
                        <tr key={channel.id}>
                          <td className="py-1.5 pr-3">
                            <button
                              type="button"
                              className="underline"
                              onClick={() =>
                                setOpen(open === channel.id ? null : channel.id)
                              }
                            >
                              {channel.name}
                            </button>
                          </td>
                          <td className="py-1.5 pr-3">
                            {STATUS_LABEL[profile?.status ?? "not_started"]}
                          </td>
                          <td className="py-1.5 pr-3">{n(entry?.views)}</td>
                          <td className="py-1.5 pr-3">{n(entry?.clicks)}</td>
                          <td className="py-1.5 pr-3">
                            <Change
                              pct={
                                last
                                  ? (changeOf(
                                      data.entries,
                                      channel.id,
                                      "clicks",
                                      last,
                                    )?.pct ?? null)
                                  : null
                              }
                            />
                          </td>
                          <td className="py-1.5 pr-3">{n(entry?.items)}</td>
                          <td className="py-1.5 pr-3">{n(entry?.issues)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Panel>
            {open ? (
              <ChannelCard
                key={open}
                projectId={projectId}
                channel={CHANNEL_BY_ID.get(open) ?? CHANNELS[0]}
                profile={profileOf(CHANNEL_BY_ID.get(open) ?? CHANNELS[0])}
                entries={entriesOf(CHANNEL_BY_ID.get(open) ?? CHANNELS[0])}
                month={data.month}
              />
            ) : (
              <p className="o-hint">
                Pick a channel above to set its status, add numbers and see how
                to do well on it.
              </p>
            )}
          </>
        ) : null}
      </div>
    </PageFrame>
  );
}
