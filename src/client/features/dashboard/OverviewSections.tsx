import type { UseQueryResult } from "@tanstack/react-query";
import type {
  getDashboardActivation,
  getDashboardOverview,
} from "@/serverFunctions/dashboard";
import { SearchPanel } from "./SearchPanel";
import { GbpScorePanel } from "./GbpScorePanel";
import { PageScorePanel } from "./PageScorePanel";
import { LocalTotalsPanel } from "./LocalTotalsPanel";
import { AiNumbersPanel } from "./AiNumbersPanel";
import { TargetsPanel } from "./TargetsPanel";
import { BingPanel } from "./BingPanel";
import { AllSearchPropertiesPanel } from "./AllSearchPropertiesPanel";
import { Ga4Card } from "./Ga4Card";
import { RankingsPanel } from "./RankingsPanel";
import { SiteHealthPanel } from "./SiteHealthPanel";
import { DashboardLinkActivity } from "./DashboardLinkActivity";
import { AttentionPanel } from "./AttentionPanel";
import { AiAnswersPanel } from "./AiAnswersPanel";
import { DoThisNowPanel } from "./DoThisNowPanel";
import { MonthOnMonthPanel } from "./MonthOnMonthPanel";
import { SearchTrendsPanel } from "./SearchTrendsPanel";
import { WorkPanel } from "./WorkPanel";
import { SectionNav } from "./SectionNav";
import { SectionHead } from "./insightsParts";

type Activation = Awaited<ReturnType<typeof getDashboardActivation>>;
type Overview = Awaited<ReturnType<typeof getDashboardOverview>>;

/**
 * The overview, top to bottom: what needs a decision, the numbers month by
 * month, what moved in search, what the team is doing, then each source and
 * the site's health in detail.
 */
export function OverviewSections({
  projectId,
  activation,
  overview,
  overviewQuery,
}: {
  projectId: string;
  activation: Activation;
  overview: Overview | undefined;
  overviewQuery: UseQueryResult<Overview>;
}) {
  const gscConnected = activation.gsc.connected;
  const ga4Connected = activation.ga4.connected;
  return (
    <>
      <SectionNav
        items={[
          { id: "glance", label: "At a glance" },
          { id: "month", label: "Month on month" },
          { id: "trends", label: "Search trends" },
          { id: "work", label: "Work" },
          { id: "sources", label: "Sources" },
          { id: "health", label: "Site health" },
        ]}
      />
      {/* One order for every project, from "what needs me" down to the
          detail behind it, so the page reads top to bottom. */}
      <SectionHead
        id="glance"
        title="At a glance"
        hint="The headline numbers and what needs a decision."
      />
      <div className="o-dash-grid">
        <DoThisNowPanel projectId={projectId} />
        <AiAnswersPanel projectId={projectId} />
        <AttentionPanel
          projectId={projectId}
          missing={[
            ...(gscConnected ? [] : ["Search Console"]),
            ...(ga4Connected ? [] : ["Google Analytics"]),
          ]}
        />
      </div>
      <SectionHead
        id="month"
        title="Month on month"
        hint="Every property and source, four months side by side."
      />
      <div className="o-dash-grid">
        <MonthOnMonthPanel projectId={projectId} />
      </div>
      <SectionHead
        id="trends"
        title="Search trends"
        hint="New, rising and falling searches and pages."
      />
      <div className="o-dash-grid">
        <SearchTrendsPanel projectId={projectId} connected={gscConnected} />
      </div>
      <SectionHead
        id="work"
        title="Work and targets"
        hint="What the team is doing about it, and where each goal stands."
      />
      <div className="o-dash-grid">
        <WorkPanel projectId={projectId} />
        <TargetsPanel projectId={projectId} />
      </div>
      <SectionHead
        id="sources"
        title="Sources in detail"
        hint="Each source on its own, for the last 7, 28 or 90 days."
      />
      <div className="o-dash-grid" role="tabpanel" aria-label="Overview">
        <SearchPanel
          projectId={projectId}
          connected={gscConnected}
          siteUrl={activation.gsc.siteUrl}
        />
        {gscConnected ? (
          <AllSearchPropertiesPanel projectId={projectId} />
        ) : null}
        {ga4Connected || !activation.ga4.cardDismissedAt ? (
          <Ga4Card projectId={projectId} connected={ga4Connected} />
        ) : null}
        <BingPanel projectId={projectId} />
        <LocalTotalsPanel projectId={projectId} />
        <PageScorePanel projectId={projectId} />
        <GbpScorePanel projectId={projectId} />
        <AiNumbersPanel projectId={projectId} />
        <RankingsPanel projectId={projectId} domain={activation.domain} />
      </div>
      <SectionHead
        id="health"
        title="Site health and links"
        hint="Technical checks and who links to you."
      />
      <div className="o-dash-grid">
        <SiteHealthPanel
          projectId={projectId}
          domain={activation.domain}
          audit={overview?.audit ?? null}
          error={overviewQuery.isError ? overviewQuery.error : null}
          retrying={overviewQuery.isFetching}
          onRetry={() => void overviewQuery.refetch()}
        />
        {activation.domain ? (
          <DashboardLinkActivity
            projectId={projectId}
            domain={activation.domain}
          />
        ) : null}
      </div>
    </>
  );
}
