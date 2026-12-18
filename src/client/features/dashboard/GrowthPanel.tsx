import { useQuery } from "@tanstack/react-query";
import { formatCount } from "@/client/features/search-performance/SearchPerformanceColumns";
import {
  METRICS,
  METRIC_SHORT,
  changePct,
  monthlyTotals,
  type Month,
} from "@/shared/growth/growth";
import { growthQuery } from "./growthQuery";
import { DashPanel } from "./parts";

const monthName = (month: string) =>
  new Date(`${month}T00:00:00.000Z`).toLocaleDateString("en-IN", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  });

function Change({ value }: { value: number | null }) {
  if (value === null) return <span className="text-[var(--o-ink-2)]">new</span>;
  const tone =
    value > 0
      ? "text-[#15803d]"
      : value < 0
        ? "text-[#dc2626]"
        : "text-[var(--o-ink-2)]";
  return (
    <span className={tone}>
      {value > 0 ? "+" : ""}
      {value}%
    </span>
  );
}

function Cell({
  month,
  before,
  top,
}: {
  month: Month;
  before: Month | null;
  top: number;
}) {
  // A month still running is judged on the pace it's on, not the part so far.
  const figure = month.pace ?? month.value;
  const change = before ? changePct(before.value, figure) : null;
  return (
    <td className="align-top">
      <div className="font-medium">
        {formatCount(month.value)}
        {month.partial ? (
          <span className="ml-1 text-[11px] font-normal text-[var(--o-ink-2)]">
            so far
          </span>
        ) : null}
      </div>
      <div
        className="my-1 h-1.5 rounded bg-[var(--o-dash-c1)]"
        style={{
          width: `${Math.max(2, (figure / top) * 100)}%`,
          opacity: month.partial ? 0.5 : 1,
        }}
        aria-hidden="true"
      />
      <div className="text-[11px]">
        {before ? <Change value={change} /> : null}
        {month.partial && month.pace !== null ? (
          <span className="text-[var(--o-ink-2)]">
            {" "}
            · on pace for {formatCount(month.pace)}
          </span>
        ) : null}
      </div>
    </td>
  );
}

/** Each month against the one before, for every number a target can use. */
export function GrowthPanel({ projectId }: { projectId: string }) {
  const query = useQuery(growthQuery(projectId));
  const data = query.data;
  const rows = data
    ? METRICS.map((metric) => {
        const points = data.series[metric];
        return {
          metric,
          months: points ? monthlyTotals(points, data.today, 4) : null,
        };
      })
    : [];
  const head = rows.find((r) => r.months)?.months ?? null;

  return (
    <DashPanel
      id="growth"
      wide
      title="Month on month"
      meta="Each month against the one before"
    >
      {query.isError ? (
        <p className="o-dash-props-msg">Couldn't load the monthly numbers.</p>
      ) : !data ? (
        <p className="o-dash-props-msg">Loading…</p>
      ) : !head ? (
        <p className="o-dash-props-msg">
          Connect Search Console or Google Analytics to see monthly growth.
        </p>
      ) : (
        <>
          <table className="o-dash-props">
            <thead>
              <tr>
                <th>Metric</th>
                {head.map((m) => (
                  <th key={m.month}>{monthName(m.month)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ metric, months }) => {
                const top = Math.max(
                  1,
                  ...(months ?? []).map((m) => m.pace ?? m.value),
                );
                return (
                  <tr key={metric}>
                    <td className="align-top">{METRIC_SHORT[metric]}</td>
                    {months ? (
                      months.map((m, i) => (
                        <Cell
                          key={m.month}
                          month={m}
                          before={months[i - 1] ?? null}
                          top={top}
                        />
                      ))
                    ) : (
                      <td
                        colSpan={head.length}
                        className="text-[var(--o-ink-2)]"
                      >
                        Not connected
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="o-dash-props-msg">
            The month in progress is compared on the pace it's on, so a half
            month isn't read as a drop. Search Console runs a couple of days
            behind.
          </p>
        </>
      )}
    </DashPanel>
  );
}
