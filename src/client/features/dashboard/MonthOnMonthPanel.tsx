import { useQuery } from "@tanstack/react-query";
import {
  scoreOf,
  type MonthlyRow,
  type MonthCell,
} from "@/shared/dashboard/monthly";
import { DashPanel } from "./parts";
import { monthlyOtherQuery, monthlySearchQuery } from "./insightsQueries";
import { ChangeChip, Spark, figure, monthName } from "./insightsParts";

const GROUPS: { id: MonthlyRow["group"]; title: string }[] = [
  { id: "search", title: "Search" },
  { id: "site", title: "Website traffic" },
  { id: "ai", title: "AI assistants" },
  { id: "local", title: "Google Business Profiles" },
  { id: "channels", title: "Other channels" },
];

function Cell({ row, cell }: { row: MonthlyRow; cell: MonthCell }) {
  const empty = cell.days === 0;
  return (
    <div className="o-di-m" data-now={cell.partial ? "" : undefined}>
      <span className="o-di-mn">{monthName(cell.month)}</span>
      <b>{empty ? "-" : figure(row, cell.value)}</b>
      {cell.partial && cell.pace !== null && !empty ? (
        <i>pace {figure(row, cell.pace)}</i>
      ) : cell.partial && !empty ? (
        <i>so far</i>
      ) : null}
    </div>
  );
}

function Row({ row }: { row: MonthlyRow }) {
  const score = scoreOf(row);
  return (
    <li className="o-di-row">
      <div className="o-di-name">
        <span>{row.label}</span>
        <ChangeChip row={row} score={score} />
      </div>
      <div className="o-di-months">
        {row.months.map((cell) => (
          <Cell key={cell.month} row={row} cell={cell} />
        ))}
      </div>
      <Spark row={row} />
    </li>
  );
}

function Group({ title, rows }: { title: string; rows: MonthlyRow[] }) {
  const scopes: { scope: string; rows: MonthlyRow[] }[] = [];
  for (const row of rows) {
    const scope = row.scope ?? "";
    const found = scopes.find((s) => s.scope === scope);
    if (found) found.rows.push(row);
    else scopes.push({ scope, rows: [row] });
  }
  return (
    <details className="o-di-group" open>
      <summary>
        {title}
        <span>{rows[0]?.source}</span>
      </summary>
      {scopes.map(({ scope, rows: list }) => (
        <div key={scope} className="o-di-scope">
          {scope ? <h3>{scope}</h3> : null}
          <ul>
            {list.map((row) => (
              <Row key={row.id} row={row} />
            ))}
          </ul>
        </div>
      ))}
    </details>
  );
}

/**
 * Every number the tool can read, month by month, each with the same good or
 * bad reading. Search Console covers every property on the project, not only
 * the website.
 */
export function MonthOnMonthPanel({ projectId }: { projectId: string }) {
  const search = useQuery(monthlySearchQuery(projectId));
  const other = useQuery(monthlyOtherQuery(projectId));
  const rows = [...(search.data?.rows ?? []), ...(other.data?.rows ?? [])];
  const loading = search.isPending || other.isPending;
  const failed = search.isError && other.isError;
  const read = search.data;
  return (
    <DashPanel
      id="month-on-month"
      wide
      title="Month on month"
      meta={
        read && read.propertiesTotal > 1
          ? `${read.propertiesRead} of ${read.propertiesTotal} search properties`
          : "Last four months"
      }
    >
      <div className="o-di-body">
        {failed ? (
          <p className="o-dash-props-msg">
            Couldn't load the monthly numbers. Try again in a minute.
          </p>
        ) : loading && rows.length === 0 ? (
          <p className="o-dash-props-msg">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="o-dash-props-msg">
            Connect Search Console or Google Analytics to see monthly growth.
          </p>
        ) : (
          GROUPS.map((group) => {
            const list = rows.filter((r) => r.group === group.id);
            return list.length > 0 ? (
              <Group key={group.id} title={group.title} rows={list} />
            ) : null;
          })
        )}
        {rows.length > 0 ? (
          <p className="o-dash-props-msg">
            The month in progress is compared on the pace it's on, so a half
            month isn't read as a drop. Search Console runs about three days
            behind. {loading ? "Some sources are still loading." : ""}
          </p>
        ) : null}
      </div>
    </DashPanel>
  );
}
