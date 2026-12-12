import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { WarningIcon } from "@phosphor-icons/react";
import {
  PageFrame,
  PageHead,
  Panel,
  SectionMessage,
} from "@/client/components/optic";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { listLocalTrackers } from "@/serverFunctions/local-seo";
import {
  LOCAL_INTEL_TABS,
  type LocalIntelSearch,
  type LocalIntelTab,
} from "@/types/schemas/local-intel-search";
import { AiKeywordsTab } from "./AiKeywordsTab";
import { CitationsTab } from "./CitationsTab";
import { CompetitorsTab } from "./CompetitorsTab";
import { LocalTasksTab } from "./LocalTasksTab";
import { OrganicTab } from "./OrganicTab";
import { OverviewTab } from "./OverviewTab";
import { ReviewsTab } from "./ReviewsTab";
import { SetupTab } from "./SetupTab";
import { useLocalExtras } from "./useLocalExtras";
import { useLocalIntel } from "./useLocalIntel";
import { VisibilityTab } from "./VisibilityTab";
import { WhyTab } from "./WhyTab";

const TAB_LABEL: Record<LocalIntelTab, string> = {
  overview: "Overview",
  visibility: "Visibility",
  competitors: "Competitors",
  why: "Why",
  reviews: "Reviews",
  organic: "Local search",
  citations: "Citations",
  ai: "AI and keywords",
  tasks: "Tasks",
  setup: "Setup",
};

type Props = {
  projectId: string;
  search: LocalIntelSearch;
  onSearchChange: (next: LocalIntelSearch) => void;
};

/** Local SEO in one place: visible? how do we compare? why? what to change? */
export function LocalIntelPage({ projectId, search, onSearchChange }: Props) {
  const trackers = useQuery({
    queryKey: ["localSeo", projectId, "trackers"],
    queryFn: () => listLocalTrackers({ data: { projectId } }),
  });
  const list = trackers.data ?? [];
  const current = list.find((t) => t.id === search.location) ?? list[0] ?? null;
  return (
    <PageFrame
      head={
        <PageHead
          title="Local intelligence"
          description="Is the business visible when someone searches locally, how does it compare with nearby competitors, why, what should change, and is it working. Built from the map checks you've already run, so opening it costs nothing."
        />
      }
    >
      <div className="grid gap-4">
        {trackers.isPending ? (
          <p className="o-hint">Loading locations...</p>
        ) : null}
        {trackers.isError ? (
          <Panel>
            <SectionMessage
              icon={WarningIcon}
              tone="warn"
              title="Couldn't load locations"
            >
              {getStandardErrorMessage(trackers.error)}
            </SectionMessage>
          </Panel>
        ) : null}
        {trackers.data && list.length === 0 ? (
          <Panel>
            <p className="text-[13px]">
              No business is being tracked yet.{" "}
              <Link
                to="/p/$projectId/local-seo"
                params={{ projectId }}
                className="underline"
              >
                Add one on the Local SEO page
              </Link>
              , run a check, and this page fills in.
            </p>
          </Panel>
        ) : null}
        {current ? (
          <>
            {list.length > 1 ? (
              <label className="flex items-center gap-2 text-[13px]">
                Location
                <select
                  className="o-input"
                  value={current.id}
                  onChange={(e) =>
                    onSearchChange({ ...search, location: e.target.value })
                  }
                >
                  {list.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <Location
              key={current.id}
              projectId={projectId}
              trackerId={current.id}
              title={current.title}
              tab={search.tab ?? "overview"}
              onTab={(tab) => onSearchChange({ ...search, tab })}
            />
          </>
        ) : null}
      </div>
    </PageFrame>
  );
}

function Location(props: {
  projectId: string;
  trackerId: string;
  title: string;
  tab: LocalIntelTab;
  onTab: (tab: LocalIntelTab) => void;
}) {
  const { projectId, trackerId, tab, onTab } = props;
  const extras = useLocalExtras({ projectId, trackerId });
  const state = useLocalIntel({
    projectId,
    trackerId,
    siteFindings: extras.siteFindings,
    website: extras.website,
    extra: extras.drafts,
    extraSources: extras.sources,
  });
  const open = state.tasks.filter(
    (t) => t.status === "open" || t.status === "doing",
  ).length;
  if (state.intelQuery.isPending)
    return <p className="o-hint">Reading the saved scans...</p>;
  if (state.intelQuery.isError)
    return (
      <Panel>
        <SectionMessage
          icon={WarningIcon}
          tone="warn"
          title="Couldn't read the scans"
        >
          {getStandardErrorMessage(state.intelQuery.error)}
        </SectionMessage>
      </Panel>
    );
  const { intel, analysis } = state;
  return (
    <Panel>
      <div role="tablist" className="mb-3 flex flex-wrap gap-1.5">
        {LOCAL_INTEL_TABS.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            className={`o-btn o-sm ${tab === t ? "o-btn-primary" : "o-btn-secondary"}`}
            onClick={() => onTab(t)}
          >
            {TAB_LABEL[t]}
            {t === "tasks" ? ` (${open})` : ""}
          </button>
        ))}
      </div>
      {state.intelQuery.data?.checkRunning ? (
        <p className="o-hint mb-2">
          A check is running. This page uses the last finished one.
        </p>
      ) : null}
      {tab === "overview" ? <OverviewTab state={state} onOpen={onTab} /> : null}
      {tab === "visibility" && intel && analysis ? (
        <VisibilityTab intel={intel} analysis={analysis} />
      ) : null}
      {tab === "competitors" && analysis ? (
        <CompetitorsTab analysis={analysis} />
      ) : null}
      {tab === "why" && analysis ? <WhyTab analysis={analysis} /> : null}
      {tab === "reviews" ? <ReviewsTab extras={extras} /> : null}
      {tab === "organic" ? <OrganicTab extras={extras} /> : null}
      {tab === "citations" ? (
        <CitationsTab
          projectId={projectId}
          trackerId={trackerId}
          extras={extras}
        />
      ) : null}
      {tab === "ai" ? (
        <AiKeywordsTab
          projectId={projectId}
          trackerId={trackerId}
          extras={extras}
          state={state}
        />
      ) : null}
      {tab === "tasks" ? <LocalTasksTab state={state} /> : null}
      {tab === "setup" ? (
        <SetupTab projectId={projectId} trackerId={trackerId} extras={extras} />
      ) : null}
    </Panel>
  );
}
