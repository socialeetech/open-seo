import type { ConsolidatedRow } from "@/shared/dashboard/consolidate";
import { sharesOf } from "@/shared/dashboard/consolidate";
import { scoreOf } from "@/shared/dashboard/monthly";
import {
  ChangeChip,
  figure,
  monthName,
} from "@/client/features/dashboard/insightsParts";
import { memberName } from "./MomChart";

/**
 * Each number that was added up from more than one property or source, split
 * back out: its months, its share of the latest month and how it moved.
 */
export function MomBreakdown({ rows }: { rows: ConsolidatedRow[] }) {
  const split = rows.filter((r) => r.members.length > 1);
  if (split.length === 0) {
    return (
      <p className="o-dash-props-msg">
        Every number here comes from one source, so there is nothing to split.
        Add a second Search Console property or connect Bing and it will show
        here.
      </p>
    );
  }
  return (
    <div className="o-mom-split">
      {split.map((row) => {
        const shares = sharesOf(row);
        const months = row.months;
        return (
          <section key={row.id}>
            <h3>{row.label}</h3>
            <div className="o-mom-scroll" tabIndex={0}>
              <table className="o-mom-table">
                <thead>
                  <tr>
                    <th scope="col">Part</th>
                    {months.map((cell) => (
                      <th key={cell.month} scope="col" className="o-mom-n">
                        {monthName(cell.month)}
                        {cell.partial ? " *" : ""}
                      </th>
                    ))}
                    <th scope="col" className="o-mom-n">
                      Share of latest
                    </th>
                    <th scope="col" className="o-mom-n">
                      Against last month
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {row.members.map((member) => {
                    const share = shares.find((s) => s.id === member.id)?.share;
                    return (
                      <tr key={member.id}>
                        <th scope="row">
                          <span>{memberName(member)}</span>
                          <small>{member.source}</small>
                        </th>
                        {member.months.map((cell) => (
                          <td key={cell.month} className="o-mom-n">
                            {cell.days === 0 ? "-" : figure(member, cell.value)}
                          </td>
                        ))}
                        <td className="o-mom-n">
                          {share === null || share === undefined
                            ? "-"
                            : `${share}%`}
                        </td>
                        <td className="o-mom-n">
                          <ChangeChip row={member} score={scoreOf(member)} />
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="o-mom-total">
                    <th scope="row">All together</th>
                    {months.map((cell) => (
                      <td key={cell.month} className="o-mom-n">
                        {cell.days === 0 ? "-" : figure(row, cell.value)}
                      </td>
                    ))}
                    <td className="o-mom-n">100%</td>
                    <td className="o-mom-n">
                      <ChangeChip row={row} score={scoreOf(row)} />
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </div>
  );
}
