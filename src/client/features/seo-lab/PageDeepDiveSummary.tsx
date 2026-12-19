import { fmtInt, Panel, PanelHead, Seg } from "@/client/components/optic";
import { SectionMessage } from "@/client/components/optic";
import { WarningIcon } from "@phosphor-icons/react";
import { pct, Tile, TileGrid } from "./PageDeepDiveParts";
import type { Traffic } from "./pageDeepDiveModel";
import { formatSeconds } from "./pageLabels";

function SourceNote({ name, message }: { name: string; message: string }) {
  return (
    <SectionMessage
      icon={WarningIcon}
      tone="warn"
      title={`${name} couldn't be read`}
    >
      {message}
    </SectionMessage>
  );
}

function SearchTiles({ traffic }: { traffic: Traffic }) {
  const { status, totals } = traffic.search;
  if (status.state === "error") {
    return <SourceNote name="Search Console" message={status.message} />;
  }
  if (status.state === "not_connected") {
    return (
      <p className="o-hint">
        Connect Search Console in Settings, then Integrations, to see
        impressions, clicks and position.
      </p>
    );
  }
  return (
    <>
      <p className="o-hint">{`Search, last ${traffic.days} days.`}</p>
      <TileGrid>
        <Tile
          label="Impressions"
          value={fmtInt(totals.impressions)}
          hint="Times it appeared in results"
        />
        <Tile label="Clicks" value={fmtInt(totals.clicks)} />
        <Tile
          label="Click-through rate"
          value={pct(
            totals.impressions > 0 ? totals.clicks / totals.impressions : null,
          )}
        />
        <Tile
          label="Average position"
          value={totals.position?.toFixed(1) ?? "-"}
        />
      </TileGrid>
    </>
  );
}

function VisitTiles({ traffic }: { traffic: Traffic }) {
  const { status, data } = traffic.ga;
  if (status.state === "error") {
    return <SourceNote name="Google Analytics" message={status.message} />;
  }
  if (status.state === "not_connected" || !data) {
    return (
      <p className="o-hint">
        Connect Google Analytics in Settings, then Integrations, to see visits
        and time on page.
      </p>
    );
  }
  const first =
    data.landing && data.page.views > 0
      ? Math.min(1, data.landing.sessions / data.page.views)
      : null;
  return (
    <>
      <p className="o-hint">{`Visits, last ${traffic.days} days.`}</p>
      <TileGrid>
        <Tile
          label="Visits that start here"
          value={fmtInt(data.landing?.sessions ?? 0)}
          hint="Landing page views, all sources"
        />
        <Tile
          label="Page views"
          value={fmtInt(data.page.views)}
          hint={`${fmtInt(data.page.users)} people`}
        />
        <Tile
          label="Time per visit that starts here"
          value={formatSeconds(data.landing?.avgSeconds)}
          hint="Whole visit, after landing here"
        />
        <Tile
          label="Time on this page"
          value={formatSeconds(data.page.avgSeconds)}
          hint="Per person, all visits"
        />
        <Tile
          label="Visitors who stayed"
          value={pct(data.landing?.engagementRate)}
          hint="Of visits that start here"
        />
        <Tile
          label="Scrolled to the bottom"
          value={
            data.scrollRate === null ? "Not tracked" : pct(data.scrollRate)
          }
          hint="Of page views"
        />
        <Tile
          label="Arrive here first"
          value={pct(first)}
          hint="Of page views"
        />
        <Tile
          label="Leads from this page"
          value={fmtInt(data.page.keyEvents)}
          hint={
            data.leadEvents.length > 0
              ? data.leadEvents
                  .slice(0, 2)
                  .map((e) => `${e.event} ${e.count}`)
                  .join(", ")
              : "Key events"
          }
        />
      </TileGrid>
    </>
  );
}

/** The scorecard: search numbers, then what visitors do. */
export function PageDeepDiveSummary({
  traffic,
  days,
  onDays,
}: {
  traffic: Traffic | undefined;
  days: 28 | 90;
  onDays: (days: 28 | 90) => void;
}) {
  return (
    <Panel labelledBy="deep-summary">
      <PanelHead
        id="deep-summary"
        title="How this page is doing"
        actions={
          <Seg
            label="Period"
            size="sm"
            value={days}
            onChange={onDays}
            options={[
              { value: 28, label: "28 days" },
              { value: 90, label: "90 days" },
            ]}
          />
        }
      />
      {traffic ? (
        <>
          <SearchTiles traffic={traffic} />
          <VisitTiles traffic={traffic} />
        </>
      ) : (
        <p className="o-hint">Reading Search Console and Analytics…</p>
      )}
    </Panel>
  );
}
