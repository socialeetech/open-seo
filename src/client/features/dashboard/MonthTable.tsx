import { Fragment } from "react";
import { Link } from "@tanstack/react-router";
import type { ConsolidatedRow } from "@/shared/dashboard/consolidate";
import { scoreOf, type MonthlyRow } from "@/shared/dashboard/monthly";
import { ChangeChip, Spark, figure, monthName } from "./insightsParts";

export const GROUP_TITLE: Record<MonthlyRow["group"], string> = {
  search: "Search",
  site: "Website traffic",
  ai: "AI assistants",
  local: "Google Business Profiles",
  channels: "Other channels",
};

const ORDER: MonthlyRow["group"][] = [
  "search",
  "site",
  "ai",
  "local",
  "channels",
];

function sourcesNote(row: ConsolidatedRow): string {
  if (row.members.length < 2) return row.source;
  return `${row.members.length} sources added up`;
}

/**
 * One row per number, months across, the change and a trend line. Wide, so it
 * scrolls sideways on a phone with the metric name pinned on the left.
 */
export function MonthTable({
  rows,
  projectId,
  onPick,
  picked,
}: {
  rows: ConsolidatedRow[];
  projectId: string;
  /** On the detail page, a row can be picked to draw it in the chart. */
  onPick?: (family: string) => void;
  picked?: string;
}) {
  const months = rows[0]?.months ?? [];
  return (
    <div className="o-mom-scroll" tabIndex={0}>
      <table className="o-mom-table">
        <thead>
          <tr>
            <th scope="col">Number</th>
            {months.map((cell) => (
              <th key={cell.month} scope="col" className="o-mom-n">
                {monthName(cell.month)}
                {cell.partial ? " *" : ""}
              </th>
            ))}
            <th scope="col" className="o-mom-n">
              Against last month
            </th>
            <th scope="col">
              <span className="o-sr">Trend</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {ORDER.map((group) => {
            const list = rows.filter((r) => r.group === group);
            if (list.length === 0) return null;
            return (
              <Fragment key={group}>
                <tr className="o-mom-group">
                  <th scope="colgroup" colSpan={months.length + 3}>
                    {GROUP_TITLE[group]}
                  </th>
                </tr>
                {list.map((row) => (
                  <tr
                    key={row.id}
                    data-picked={picked === row.family ? "" : undefined}
                  >
                    <th scope="row">
                      {onPick ? (
                        <button
                          type="button"
                          className="o-mom-pick"
                          onClick={() => onPick(row.family)}
                          aria-pressed={picked === row.family}
                        >
                          {row.label}
                        </button>
                      ) : (
                        <span>{row.label}</span>
                      )}
                      <small>{sourcesNote(row)}</small>
                    </th>
                    {row.months.map((cell) => (
                      <td key={cell.month} className="o-mom-n">
                        {cell.days === 0 ? "-" : figure(row, cell.value)}
                        {cell.partial && cell.pace !== null && cell.days > 0 ? (
                          <small>pace {figure(row, cell.pace)}</small>
                        ) : null}
                      </td>
                    ))}
                    <td className="o-mom-n">
                      <ChangeChip row={row} score={scoreOf(row)} />
                    </td>
                    <td>
                      <Spark row={row} />
                    </td>
                  </tr>
                ))}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      <p className="o-mom-foot">
        * The month in progress is compared on the pace it's on, so a half month
        isn't read as a drop.{" "}
        {onPick ? null : (
          <Link
            to="/p/$projectId/month-on-month"
            params={{ projectId }}
            className="o-mom-more"
          >
            Chart and breakdown by source
          </Link>
        )}
      </p>
    </div>
  );
}
