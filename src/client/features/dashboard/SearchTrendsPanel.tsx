import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Seg } from "@/client/components/optic";
import { formatCount } from "@/client/features/search-performance/SearchPerformanceColumns";
import type { Striking, TrendItem, TrendKind } from "@/shared/dashboard/trends";
import { DashPanel, pathOf } from "./parts";
import { trendsQuery } from "./insightsQueries";

type Mode = "queries" | "pages";

const MODES = [
  { value: "queries" as const, label: "Searches" },
  { value: "pages" as const, label: "Pages" },
];

const SECTIONS: { kind: TrendKind; title: string; hint: string }[] = [
  {
    kind: "new",
    title: "New",
    hint: "Not seen the 28 days before, now getting impressions.",
  },
  {
    kind: "rising",
    title: "Rising",
    hint: "Clearly more impressions or clicks than before.",
  },
  {
    kind: "falling",
    title: "Falling",
    hint: "Lost a good share of their clicks.",
  },
  {
    kind: "lost",
    title: "Stopped",
    hint: "Brought clicks before and brought none now.",
  },
];

const pos = (value: number | null) =>
  value === null ? "" : `pos ${value.toFixed(1)}`;

function Item({ item, mode }: { item: TrendItem; mode: Mode }) {
  const label = mode === "pages" ? pathOf(item.key) : item.key;
  return (
    <li className="o-di-trend">
      <span className="o-di-trend-k" title={item.key}>
        {label}
      </span>
      <span className="o-di-trend-n">
        {item.kind === "new" ? (
          <>{formatCount(item.impressions)} impressions</>
        ) : (
          <>
            {formatCount(item.prevClicks)} → {formatCount(item.clicks)} clicks
          </>
        )}
        {item.position !== null ? <em>{pos(item.position)}</em> : null}
      </span>
    </li>
  );
}

function Striker({ row, mode }: { row: Striking; mode: Mode }) {
  return (
    <li className="o-di-trend">
      <span className="o-di-trend-k" title={row.key}>
        {mode === "pages" ? pathOf(row.key) : row.key}
      </span>
      <span className="o-di-trend-n">
        {formatCount(row.impressions)} impressions
        <em>pos {row.position.toFixed(1)}</em>
      </span>
    </li>
  );
}

/**
 * What moved in search: new and rising searches to build on, falling and
 * stopped ones to protect, and searches sitting just off page one.
 */
export function SearchTrendsPanel({
  projectId,
  connected,
}: {
  projectId: string;
  connected: boolean;
}) {
  const [mode, setMode] = useState<Mode>("queries");
  const query = useQuery({ ...trendsQuery(projectId), enabled: connected });
  const data = query.data && query.data.connected ? query.data : null;
  const trends = data ? data[mode] : null;
  return (
    <DashPanel
      id="search-trends"
      wide
      title="Search trends"
      meta={
        data
          ? `Last ${data.window.days} days against the ${data.window.days} before`
          : undefined
      }
      action={
        data ? (
          <Seg
            size="sm"
            label="Show"
            value={mode}
            onChange={setMode}
            options={MODES.map((m) => ({ ...m }))}
          />
        ) : null
      }
    >
      <div className="o-di-body">
        {!connected ? (
          <p className="o-dash-props-msg">
            Connect Search Console to see new and rising searches.
          </p>
        ) : query.isError ? (
          <p className="o-dash-props-msg">
            Couldn't read search trends. Try again in a minute.
          </p>
        ) : !data ? (
          <p className="o-dash-props-msg">Reading Search Console…</p>
        ) : (
          <>
            <div className="o-di-trends">
              {SECTIONS.map((section) => {
                const list = trends?.[section.kind] ?? [];
                return (
                  <section
                    key={section.kind}
                    className="o-di-tcol"
                    data-kind={section.kind}
                  >
                    <h3>
                      {section.title}
                      <span>{list.length}</span>
                    </h3>
                    <p>{section.hint}</p>
                    {list.length === 0 ? (
                      <p className="o-di-none">None this period.</p>
                    ) : (
                      <ul>
                        {list.map((item) => (
                          <Item key={item.key} item={item} mode={mode} />
                        ))}
                      </ul>
                    )}
                  </section>
                );
              })}
            </div>
            {mode === "queries" && data.striking.length > 0 ? (
              <section className="o-di-tcol o-di-strike">
                <h3>
                  Close to page one<span>{data.striking.length}</span>
                </h3>
                <p>
                  People already see these at the foot of page one or on page
                  two. A small push can move them up.
                </p>
                <ul>
                  {data.striking.map((row) => (
                    <Striker key={row.key} row={row} mode={mode} />
                  ))}
                </ul>
              </section>
            ) : null}
          </>
        )}
      </div>
    </DashPanel>
  );
}
