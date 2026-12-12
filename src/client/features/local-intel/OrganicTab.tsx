import { WarningIcon } from "@phosphor-icons/react";
import { Panel, PanelHead, SectionMessage } from "@/client/components/optic";
import { pct, Stat } from "./parts";
import type { LocalExtras } from "./useLocalExtras";

const MAX_QUERIES = 30;

const pathOf = (page: string) => {
  try {
    return new URL(page).pathname;
  } catch {
    return page;
  }
};

/** Web results for searches with a place or "near me" in them, from Search Console. */
export function OrganicTab({ extras }: { extras: LocalExtras }) {
  const { plan, organic, places } = extras;
  if (plan.isPending)
    return <p className="o-hint">Reading Search Console...</p>;
  const status = plan.data?.gsc.status;
  if (plan.isError || !plan.data || status?.state !== "ok")
    return (
      <SectionMessage
        icon={WarningIcon}
        tone="warn"
        title="Search Console isn't giving us data"
      >
        {status?.state === "error"
          ? status.message
          : "Connect Search Console for this project to see which local searches bring the site up."}
      </SectionMessage>
    );
  if (!organic) return null;
  const { ranges } = plan.data.gsc;
  return (
    <div className="grid gap-4">
      <dl className="o-metrics">
        <Stat label="Local searches" value={organic.queries.length} />
        <Stat label="Clicks" value={organic.clicks} />
        <Stat label="Impressions" value={organic.impressions} />
        <Stat
          label="Share of site clicks"
          value={pct(organic.clickShare)}
          hint="Clicks from local searches as a share of all clicks."
        />
      </dl>
      <p className="o-hint">
        Searches from {ranges.current.startDate} to {ranges.current.endDate}{" "}
        that name one of the places below or say "near me". The place list comes
        from Setup{places.length === 0 ? " (nothing there yet)" : ""}. This is
        the website's side of local search. The map checks cover the map side.
      </p>
      {places.length === 0 ? (
        <p className="o-hint">
          No places yet, so only "near me" searches are counted. Add the areas
          this business serves in Setup.
        </p>
      ) : (
        <Panel>
          <PanelHead title="By place" />
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-[var(--o-line)] text-left text-[12px] text-[var(--o-ink-2)]">
                <th className="py-1.5 pr-3 font-medium">Place</th>
                <th className="pr-3 font-medium">Searches</th>
                <th className="pr-3 font-medium">Impressions</th>
                <th className="pr-3 font-medium">Clicks</th>
                <th className="pr-3 font-medium">Best position</th>
              </tr>
            </thead>
            <tbody>
              {organic.byPlace.map((p) => (
                <tr key={p.place} className="border-b border-[var(--o-line)]">
                  <td className="py-1.5 pr-3">{p.place}</td>
                  <td className="pr-3 tabular-nums">{p.queries}</td>
                  <td className="pr-3 tabular-nums">{p.impressions}</td>
                  <td className="pr-3 tabular-nums">{p.clicks}</td>
                  <td className="pr-3 tabular-nums">
                    {p.bestPosition === null ? "-" : p.bestPosition.toFixed(1)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
      <Panel>
        <PanelHead title="Local searches" count={organic.queries.length} />
        {organic.queries.length === 0 ? (
          <p className="o-hint">
            No local searches in this window. Either the site doesn't show for
            them yet, or the place names in Setup don't match how people type
            them.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-[13px]">
              <thead>
                <tr className="border-b border-[var(--o-line)] text-left text-[12px] text-[var(--o-ink-2)]">
                  <th className="py-1.5 pr-3 font-medium">Search</th>
                  <th className="pr-3 font-medium">Position</th>
                  <th className="pr-3 font-medium">Impressions</th>
                  <th className="pr-3 font-medium">Clicks</th>
                  <th className="pr-3 font-medium">Page</th>
                </tr>
              </thead>
              <tbody>
                {organic.queries.slice(0, MAX_QUERIES).map((q) => (
                  <tr key={q.query} className="border-b border-[var(--o-line)]">
                    <td className="py-1.5 pr-3">{q.query}</td>
                    <td className="pr-3 tabular-nums">
                      {q.position.toFixed(1)}
                    </td>
                    <td className="pr-3 tabular-nums">{q.impressions}</td>
                    <td className="pr-3 tabular-nums">{q.clicks}</td>
                    <td className="pr-3 text-[var(--o-ink-2)]">
                      {pathOf(q.pages[0] ?? "")}
                      {q.pages.length > 1 ? ` +${q.pages.length - 1}` : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {organic.queries.length > MAX_QUERIES ? (
          <p className="o-hint mt-2">
            Showing the {MAX_QUERIES} with most impressions of{" "}
            {organic.queries.length}.
          </p>
        ) : null}
      </Panel>
    </div>
  );
}
