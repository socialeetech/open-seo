import { Panel, PanelHead } from "@/client/components/optic";
import type { LocalAnalysis } from "./useLocalIntel";
import { pct } from "./parts";

const fmt = (n: number | null, digits = 0) =>
  n === null ? "-" : n.toFixed(digits);

export function CompetitorsTab({ analysis }: { analysis: LocalAnalysis }) {
  const { league, sectors } = analysis;
  const rows = [league.own, ...league.rivals.slice(0, 15)];
  if (league.cells === 0)
    return (
      <p className="o-hint">
        No finished scan yet. Competitors appear after the first check.
      </p>
    );
  return (
    <div className="grid gap-4">
      <Panel>
        <PanelHead title="Who shows up where" />
        <p className="o-hint mb-2">
          Every business is scored over the same {league.cells} spots (each
          keyword at each map point). "Takes spots from you" counts the spots
          where they're in the top 3 and you aren't.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-[13px]">
            <thead>
              <tr className="border-b border-[var(--o-line)] text-left text-[12px] text-[var(--o-ink-2)]">
                <th className="py-1.5 pr-3 font-medium">Business</th>
                <th className="pr-3 font-medium">Top 3 on</th>
                <th className="pr-3 font-medium">Seen on</th>
                <th className="pr-3 font-medium">Avg rank</th>
                <th className="pr-3 font-medium">Rating</th>
                <th className="pr-3 font-medium">Reviews</th>
                <th className="pr-3 font-medium">Reviews a month</th>
                <th className="pr-3 font-medium">You beat them</th>
                <th className="pr-3 font-medium">Takes spots from you</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.key}
                  className={`border-b border-[var(--o-line)] ${r.own ? "bg-[var(--o-surface-2,#f4f4f5)] font-medium" : ""}`}
                >
                  <td className="py-1.5 pr-3">
                    {r.title}
                    {r.own ? <span className="o-chip ml-2">You</span> : null}
                    {r.address ? (
                      <div className="text-[11px] font-normal text-[var(--o-ink-3)]">
                        {r.address}
                      </div>
                    ) : null}
                  </td>
                  <td className="pr-3 tabular-nums">{pct(r.top3Share)}</td>
                  <td className="pr-3 tabular-nums">{pct(r.coverage)}</td>
                  <td className="pr-3 tabular-nums">
                    {r.avgRankAll.toFixed(1)}
                  </td>
                  <td className="pr-3 tabular-nums">{fmt(r.rating, 1)}</td>
                  <td className="pr-3 tabular-nums">{r.reviews ?? "-"}</td>
                  <td className="pr-3 tabular-nums">{fmt(r.reviewPace, 1)}</td>
                  <td className="pr-3 tabular-nums">
                    {r.versus
                      ? `${r.versus.wins} / ${r.versus.wins + r.versus.losses}`
                      : "-"}
                  </td>
                  <td className="pr-3 tabular-nums">
                    {r.versus ? r.versus.takeovers : "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {league.rivals.length > 15 ? (
          <p className="o-hint mt-2">
            Showing the 15 who hurt most of {league.rivals.length}.
          </p>
        ) : null}
        <p className="o-hint mt-2">
          Reviews a month needs two checks at least five days apart. Their
          category isn't in the saved scans yet; it will show after the next
          check.
        </p>
      </Panel>

      <Panel>
        <PanelHead title="Who holds each side of the map" />
        <ul className="divide-y divide-[var(--o-line)] text-[13px]">
          {sectors.map((s) => (
            <li key={s.sector} className="flex flex-wrap gap-x-4 py-1.5">
              <span className="w-10 font-medium">{s.sector}</span>
              <span className="w-40 text-[var(--o-ink-2)]">
                You: top 3 on {s.ownTop3} of {s.cells}
              </span>
              <span>
                {s.leader
                  ? `${s.leader.title}: ${s.leader.top3}`
                  : "Nobody else in the top 3"}
              </span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
