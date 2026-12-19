import { useQuery } from "@tanstack/react-query";
import { Btn } from "@/client/components/optic";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { fmtCount } from "./readoutFormat";
import { opportunitiesQuery } from "./seoLabQueries";

// Where a test is most likely to pay off: pages with real traffic that turn
// fewer visits into key events than the site's typical page.

export function ExperimentOpportunities({
  projectId,
  onTest,
}: {
  projectId: string;
  onTest: (url: string) => void;
}) {
  const query = useQuery(opportunitiesQuery(projectId));
  if (query.isPending) {
    return <p className="o-hint">Looking for pages worth testing...</p>;
  }
  if (query.isError) {
    return <p className="o-hint">{getStandardErrorMessage(query.error)}</p>;
  }
  const data = query.data;
  if (!data.ready) return <p className="o-hint">{data.reason}</p>;
  if (data.items.length === 0) {
    return (
      <p className="o-hint">
        No page stands out: either the site has too few key events yet, or the
        busy pages already convert at the typical rate.
      </p>
    );
  }
  return (
    <div className="grid gap-2">
      <p className="o-hint">
        Last {data.days} days. The typical page records{" "}
        {(data.benchmark * 100).toFixed(2)} key events per 100 visits. Pages
        below that, ranked by what closing the gap would add each month.
      </p>
      <table className="w-full text-[12px]">
        <thead className="text-left text-[var(--o-ink-2)]">
          <tr>
            <th className="pr-3">Page</th>
            <th className="pr-3">Visits</th>
            <th className="pr-3">Per 100</th>
            <th className="pr-3">Could add a month</th>
            <th className="pr-3">Why</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {data.items.map((item) => (
            <tr key={item.page} className="align-top">
              <td className="py-1 pr-3 break-all">{item.page}</td>
              <td className="py-1 pr-3">{fmtCount(item.sessions)}</td>
              <td className="py-1 pr-3">{(item.rate * 100).toFixed(2)}</td>
              <td className="py-1 pr-3">
                {item.extraPerMonth < 1
                  ? "under 1"
                  : `about ${fmtCount(item.extraPerMonth)}`}
              </td>
              <td className="py-1 pr-3 text-[var(--o-ink-2)]">
                {item.reasons.length > 0 ? item.reasons.join(". ") : "-"}
                {item.tested ? " Already tested before." : ""}
              </td>
              <td className="py-1">
                <Btn variant="secondary" onClick={() => onTest(item.url)}>
                  Test this page
                </Btn>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
