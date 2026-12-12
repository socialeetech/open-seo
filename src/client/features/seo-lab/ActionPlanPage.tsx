import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ListChecksIcon, WarningIcon } from "@phosphor-icons/react";
import {
  ExportMenu,
  PageFrame,
  PageHead,
  Panel,
  SectionMessage,
} from "@/client/components/optic";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { exportRows } from "@/client/lib/exportRows";
import type { getSeoPlan } from "@/serverFunctions/seoLab";
import { toRows } from "@/shared/seo-plan/aggregate";
import { findConflicts } from "@/shared/seo-plan/cannibalisation";
import { findDecay } from "@/shared/seo-plan/decay";
import { findOpportunities } from "@/shared/seo-plan/opportunities";
import { buildPlan, GROUP_LABEL } from "@/shared/seo-plan/plan";
import { PlanSettingsPanel } from "./PlanSettingsPanel";
import {
  ConflictsTab,
  DecayTab,
  OpportunitiesTab,
  PlanTab,
} from "./PlanTables";
import { seoPlanQuery } from "./seoLabQueries";

type Tab = "plan" | "opportunities" | "overlap" | "decay" | "settings";
type PlanData = Awaited<ReturnType<typeof getSeoPlan>>;

/** What to work on this month, scored from Search Console and saved research. */
export function ActionPlanPage({ projectId }: { projectId: string }) {
  const query = useQuery(seoPlanQuery(projectId));
  return (
    <PageFrame
      head={
        <PageHead
          title="Action plan"
          description="This month's work, ranked by how much it could add. Scored from Search Console and the keywords you've researched."
        />
      }
    >
      <div className="grid gap-4">
        {query.isPending ? (
          <p className="o-hint">Reading Search Console...</p>
        ) : null}
        {query.isError ? (
          <Panel>
            <SectionMessage
              icon={WarningIcon}
              tone="warn"
              title="Couldn't build the plan"
            >
              {getStandardErrorMessage(query.error)}
            </SectionMessage>
          </Panel>
        ) : null}
        {query.data ? <Loaded projectId={projectId} data={query.data} /> : null}
      </div>
    </PageFrame>
  );
}

function WaitingForSearchConsole({
  projectId,
  state,
  message,
  keywordCount,
}: {
  projectId: string;
  state: "not_connected" | "error";
  message: string | null;
  keywordCount: number;
}) {
  return (
    <Panel>
      <SectionMessage
        icon={ListChecksIcon}
        size="page"
        title={
          state === "not_connected"
            ? "Connect Search Console to fill this in"
            : "Search Console didn't answer"
        }
      >
        {state === "not_connected" ? (
          <>
            The plan is built from what people searched, where this site showed
            up and how many clicked. Connect Search Console in{" "}
            <a
              className="underline"
              href={`/p/${projectId}/settings?tab=integrations`}
            >
              Integrations
            </a>{" "}
            and this page fills itself in: striking-distance pages, weak
            snippets, pages splitting the same searches, and pages losing
            clicks.
          </>
        ) : (
          (message ?? "Try again in a minute.")
        )}
        {keywordCount > 0
          ? ` ${keywordCount} researched keywords are saved and will be matched against it. Until then, Content gaps shows which of them have no page.`
          : ""}
      </SectionMessage>
    </Panel>
  );
}

function Loaded({ projectId, data }: { projectId: string; data: PlanData }) {
  const [tab, setTab] = useState<Tab>("plan");
  const analysis = useMemo(() => {
    const current = toRows(data.gsc.current);
    const previous = toRows(data.gsc.previous);
    const opportunities = findOpportunities({
      current,
      previous,
      demand: data.demand,
      settings: data.settings,
    });
    const conflicts = findConflicts({ current, settings: data.settings });
    const decay = findDecay({ current, previous });
    return {
      opportunities,
      conflicts,
      decay,
      plan: buildPlan({ opportunities, conflicts, decay }),
    };
  }, [data]);

  if (data.gsc.status.state !== "ok") {
    return (
      <WaitingForSearchConsole
        projectId={projectId}
        state={data.gsc.status.state}
        message={
          data.gsc.status.state === "error" ? data.gsc.status.message : null
        }
        keywordCount={data.demand.length}
      />
    );
  }
  const tabs: Array<{ id: Tab; label: string; count?: number }> = [
    { id: "plan", label: "This month", count: analysis.plan.length },
    {
      id: "opportunities",
      label: "Opportunities",
      count: analysis.opportunities.length,
    },
    {
      id: "overlap",
      label: "Overlapping pages",
      count: analysis.conflicts.length,
    },
    { id: "decay", label: "Losing traffic", count: analysis.decay.length },
    { id: "settings", label: "Settings" },
  ];
  const exportPlan = (format: "csv" | "excel" | "sheets") =>
    exportRows({
      format,
      feature: "action-plan",
      filename: "action-plan",
      headers: ["Group", "Task", "Priority", "Estimated clicks", "What to do"],
      rows: analysis.plan.map((t) => [
        GROUP_LABEL[t.group],
        t.title,
        t.priority,
        t.estClicks ?? "",
        t.detail,
      ]),
    });
  const { ranges } = data.gsc;
  return (
    <Panel>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div role="tablist" className="flex flex-wrap gap-1.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`o-btn o-sm ${tab === t.id ? "o-btn-primary" : "o-btn-secondary"}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
              {t.count === undefined ? "" : ` (${t.count})`}
            </button>
          ))}
        </div>
        {tab === "plan" ? (
          <div className="ml-auto">
            <ExportMenu label="Export" onExport={exportPlan} />
          </div>
        ) : null}
      </div>
      {tab === "plan" ? <PlanTab tasks={analysis.plan} /> : null}
      {tab === "opportunities" ? (
        <OpportunitiesTab rows={analysis.opportunities} />
      ) : null}
      {tab === "overlap" ? <ConflictsTab rows={analysis.conflicts} /> : null}
      {tab === "decay" ? <DecayTab rows={analysis.decay} /> : null}
      {tab === "settings" ? (
        <PlanSettingsPanel projectId={projectId} settings={data.settings} />
      ) : null}
      <p className="o-hint">
        Search Console, {ranges.current.startDate} to {ranges.current.endDate},
        against {ranges.previous.startDate} to {ranges.previous.endDate}.
        Priority blends fit with the business (30%), room to move (25%), traffic
        at stake (20%), how hard it looks (15%) and trend (10%). Click gains are
        guesses from a typical click curve, so use them to order work, not to
        promise results.
        {data.gsc.capped
          ? " This site has more searches than fit in one read, so the smallest ones are left out."
          : ""}
      </p>
    </Panel>
  );
}
