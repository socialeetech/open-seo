import { Panel, PanelHead } from "@/client/components/optic";
import { monthLabel } from "@/client/features/channels/channelsQuery";
import {
  CHANNEL_BY_ID,
  changeOf,
  type ChannelId,
  type Entry,
} from "@/shared/channels/channels";
import { feedMonths } from "@/shared/ecommerce/rankingChecklist";
import { Change, num } from "./format";

/** One row per month, newest first, with clicks against the month before. */
export function FeedTrend({
  channel,
  entries,
}: {
  channel: ChannelId;
  entries: Entry[];
}) {
  const mine = entries.filter((e) => e.channel === channel);
  const months = feedMonths(mine, 12);
  const labels = CHANNEL_BY_ID.get(channel)?.labels ?? {};
  return (
    <Panel>
      <PanelHead title="Month on month" count={`${months.length} months`} />
      {months.length === 0 ? (
        <p className="o-hint">No numbers yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-left text-[12px] text-[var(--o-ink-2)]">
                <th className="py-1 pr-3 font-normal">Month</th>
                <th className="py-1 pr-3 font-normal">
                  {labels.views ?? "Views"}
                </th>
                <th className="py-1 pr-3 font-normal">
                  {labels.clicks ?? "Clicks"}
                </th>
                <th className="py-1 pr-3 font-normal">Clicks vs before</th>
                <th className="py-1 pr-3 font-normal">
                  {labels.items ?? "Products"}
                </th>
                <th className="py-1 pr-3 font-normal">
                  {labels.issues ?? "Issues"}
                </th>
              </tr>
            </thead>
            <tbody>
              {months.map((month) => {
                const row = mine.find((e) => e.month === month);
                return (
                  <tr key={month}>
                    <td className="py-1.5 pr-3">{monthLabel(month)}</td>
                    <td className="py-1.5 pr-3">{num(row?.views)}</td>
                    <td className="py-1.5 pr-3">{num(row?.clicks)}</td>
                    <td className="py-1.5 pr-3">
                      <Change
                        pct={
                          changeOf(entries, channel, "clicks", month)?.pct ??
                          null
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
      )}
    </Panel>
  );
}
