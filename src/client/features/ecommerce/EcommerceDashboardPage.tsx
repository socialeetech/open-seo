import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { WarningIcon } from "@phosphor-icons/react";
import {
  PageFrame,
  PageHead,
  Panel,
  PanelHead,
  SectionMessage,
} from "@/client/components/optic";
import {
  channelsQuery,
  monthLabel,
} from "@/client/features/channels/channelsQuery";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import {
  CHANNEL_BY_ID,
  STATUS_LABEL,
  changeOf,
  nextSteps,
  previousMonth,
  type ChannelId,
} from "@/shared/channels/channels";
import { checklistStates } from "@/shared/ecommerce/rankingChecklist";
import { FeedTrend } from "./FeedTrend";
import { RankingChecklist } from "./RankingChecklist";
import { Change, num } from "./format";

const FEEDS: ChannelId[] = ["google_merchant", "bing_merchant"];

/** The store's free product listings in one place, month on month. */
export function EcommerceDashboardPage({ projectId }: { projectId: string }) {
  const query = useQuery(channelsQuery(projectId));
  const data = query.data;
  const last = data ? previousMonth(data.month) : null;
  const steps = data
    ? nextSteps(data)
        .filter((s) => FEEDS.includes(s.channel))
        .slice(0, 5)
    : [];
  const states = data ? checklistStates(data) : {};
  return (
    <PageFrame
      head={
        <PageHead
          title="Ecommerce dashboard"
          description="How the product feeds are doing, what changed since last month, and what to do next so the website and the product listings rank without ads."
        />
      }
    >
      <div className="grid gap-4">
        {query.isError ? (
          <Panel>
            <SectionMessage
              icon={WarningIcon}
              tone="warn"
              title="Couldn't load the ecommerce numbers"
            >
              {getStandardErrorMessage(query.error)}
            </SectionMessage>
          </Panel>
        ) : null}
        {!data && !query.isError ? <p className="o-hint">Loading...</p> : null}
        {data && last ? (
          <>
            <Panel>
              <PanelHead title={`Last month, ${monthLabel(last)}`} />
              <div className="overflow-x-auto">
                <table className="w-full text-[13px]">
                  <thead>
                    <tr className="text-left text-[12px] text-[var(--o-ink-2)]">
                      <th className="py-1 pr-3 font-normal">Feed</th>
                      <th className="py-1 pr-3 font-normal">Status</th>
                      <th className="py-1 pr-3 font-normal">Views</th>
                      <th className="py-1 pr-3 font-normal">Clicks</th>
                      <th className="py-1 pr-3 font-normal">vs month before</th>
                      <th className="py-1 pr-3 font-normal">Products</th>
                      <th className="py-1 pr-3 font-normal">With issues</th>
                    </tr>
                  </thead>
                  <tbody>
                    {FEEDS.map((id) => {
                      const channel = CHANNEL_BY_ID.get(id);
                      const row = data.entries.find(
                        (e) => e.channel === id && e.month === last,
                      );
                      const profile = data.profiles.find(
                        (p) => p.channel === id,
                      );
                      return (
                        <tr key={id}>
                          <td className="py-1.5 pr-3">
                            <Link
                              to={
                                id === "google_merchant"
                                  ? "/p/$projectId/ecommerce-google"
                                  : "/p/$projectId/ecommerce-bing"
                              }
                              params={{ projectId }}
                              className="underline"
                            >
                              {channel?.name}
                            </Link>
                          </td>
                          <td className="py-1.5 pr-3">
                            {STATUS_LABEL[profile?.status ?? "not_started"]}
                          </td>
                          <td className="py-1.5 pr-3">{num(row?.views)}</td>
                          <td className="py-1.5 pr-3">{num(row?.clicks)}</td>
                          <td className="py-1.5 pr-3">
                            <Change
                              pct={
                                changeOf(data.entries, id, "clicks", last)
                                  ?.pct ?? null
                              }
                            />
                          </td>
                          <td className="py-1.5 pr-3">{num(row?.items)}</td>
                          <td className="py-1.5 pr-3">{num(row?.issues)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Panel>
            <Panel>
              <PanelHead title="What to do next" count={steps.length} />
              {steps.length === 0 ? (
                <p className="text-[13px]">
                  Nothing urgent on the feeds. Work down the checklist below.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--o-line)]">
                  {steps.map((step) => (
                    <li key={step.key} className="py-2 text-[13px]">
                      <span className="font-medium">{step.title}</span>
                      <span className="block text-[var(--o-ink-2)]">
                        {step.detail}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
            <FeedTrend channel="google_merchant" entries={data.entries} />
            <FeedTrend channel="bing_merchant" entries={data.entries} />
            <RankingChecklist projectId={projectId} states={states} />
          </>
        ) : null}
      </div>
    </PageFrame>
  );
}
