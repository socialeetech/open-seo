import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ChartLineIcon, FunnelIcon, WarningIcon } from "@phosphor-icons/react";
import {
  Btn,
  btnClass,
  PageFrame,
  PageHead,
  Panel,
  PanelHead,
  SectionMessage,
  Seg,
} from "@/client/components/optic";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { saveCroSettings } from "@/serverFunctions/cro";
import type { SiteType } from "@/shared/cro/types";
import { CauseList } from "./CauseList";
import { croSiteQuery, type Site } from "./queries";
import {
  BehaviourTable,
  FunnelPanel,
  PagesTable,
  PaidTable,
  ProductsTable,
  SourcesTable,
} from "./SiteTables";

type ReadySite = Extract<Site, { ready: true }>;

const VIEWS = [
  { value: "causes", label: "Causes" },
  { value: "traffic", label: "Traffic" },
  { value: "behaviour", label: "Behaviour" },
] as const;
type View = (typeof VIEWS)[number]["value"];

/** Why visitors don't convert: causes first, the numbers behind them after. */
export function ConversionsPage({ projectId }: { projectId: string }) {
  const query = useQuery(croSiteQuery(projectId));
  const site = query.data;
  return (
    <PageFrame
      head={
        <PageHead
          title="Conversions"
          description="Where visitors get lost, why, and what it costs you. Last 28 days."
          actions={
            // Holds its place while loading, so the title row doesn't grow.
            <div className={site?.ready ? undefined : "invisible"}>
              <SiteTypeSwitch
                projectId={projectId}
                value={site?.ready ? site.siteType : "ecommerce"}
              />
            </div>
          }
        />
      }
    >
      <div className="grid gap-4">
        {query.isPending ? (
          <Panel>
            <SectionMessage
              icon={FunnelIcon}
              size="page"
              title="Following your visitors"
            >
              Reading the funnel, pages, sources and products. This takes a few
              seconds.
            </SectionMessage>
          </Panel>
        ) : null}
        {query.isError ? (
          <Panel>
            <SectionMessage
              icon={WarningIcon}
              tone="warn"
              title="Conversions couldn't load"
            >
              {getStandardErrorMessage(query.error)}
            </SectionMessage>
          </Panel>
        ) : null}
        {site && !site.ready ? (
          <Panel>
            <SectionMessage
              icon={ChartLineIcon}
              size="page"
              title={
                site.problem.connected
                  ? "Google Analytics couldn't be read"
                  : "Connect Google Analytics first"
              }
              actions={
                <Link
                  to="/p/$projectId/settings/integrations"
                  params={{ projectId }}
                  className={btnClass("primary")}
                >
                  Open Integrations
                </Link>
              }
            >
              {site.problem.connected
                ? site.problem.message
                : "It shows who converts, from where and on which step the rest leave."}
            </SectionMessage>
          </Panel>
        ) : null}
        {site?.ready ? <Ready projectId={projectId} site={site} /> : null}
      </div>
    </PageFrame>
  );
}

function SiteTypeSwitch({
  projectId,
  value,
}: {
  projectId: string;
  value: SiteType;
}) {
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: (siteType: SiteType) =>
      saveCroSettings({ data: { projectId, siteType } }),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: croSiteQuery(projectId).queryKey }),
  });
  return (
    <Seg
      label="Kind of site"
      size="sm"
      options={[
        { value: "ecommerce", label: "Online store" },
        { value: "leads", label: "Leads" },
      ]}
      value={save.isPending ? save.variables : value}
      onChange={(next) => save.mutate(next)}
    />
  );
}

function Ready({ projectId, site }: { projectId: string; site: ReadySite }) {
  const [view, setView] = useState<View>("causes");
  const siteUrl = `https://${site.setup.domain}`;
  return (
    <>
      <Seg
        label="View"
        options={[...VIEWS]}
        value={view}
        onChange={(next) => setView(next)}
      />
      {view === "causes" ? (
        <>
          <FunnelPanel steps={site.steps} />
          <CauseList
            projectId={projectId}
            causes={site.causes}
            siteUrl={siteUrl}
            openPages
            empty="Every step, device, page and source holds up, or there are too few visits to tell. Open a page below to look closer."
          />
          <OpenPage projectId={projectId} domain={site.setup.domain} />
          <GoalPanel projectId={projectId} site={site} />
          <Missing projectId={projectId} site={site} />
        </>
      ) : null}
      {view === "traffic" ? (
        <>
          <PagesTable projectId={projectId} pages={site.pages} />
          <SourcesTable sources={site.sources} />
          {site.adQueries.length > 0 ? (
            <PaidTable
              id="cro-queries"
              title="Google Ads searches"
              header="Search"
              rows={site.adQueries}
            />
          ) : null}
          {site.campaigns.length > 0 ? (
            <PaidTable
              id="cro-campaigns"
              title="Campaigns"
              header="Campaign"
              rows={site.campaigns}
            />
          ) : null}
        </>
      ) : null}
      {view === "behaviour" ? (
        <>
          {site.products.length > 0 ? (
            <ProductsTable products={site.products} />
          ) : null}
          {site.behaviour.length > 0 ? (
            <BehaviourTable rows={site.behaviour} />
          ) : null}
          <Missing projectId={projectId} site={site} />
        </>
      ) : null}
    </>
  );
}

function OpenPage({
  projectId,
  domain,
}: {
  projectId: string;
  domain: string;
}) {
  const navigate = useNavigate();
  const [typed, setTyped] = useState("");
  return (
    <Panel labelledBy="cro-open">
      <PanelHead id="cro-open" title="Look closely at one page" />
      <form
        className="flex flex-wrap gap-2 px-[var(--o-pad)] pb-[var(--o-pad)]"
        onSubmit={(event) => {
          event.preventDefault();
          const page = typed.trim();
          if (page)
            void navigate({
              to: "/p/$projectId/conversions",
              params: { projectId },
              search: { page },
            });
        }}
      >
        <input
          className="o-input min-w-[200px] flex-1"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          placeholder={`https://${domain}/your-page`}
          aria-label="Page address"
        />
        <Btn type="submit" variant="primary" disabled={typed.trim() === ""}>
          Diagnose
        </Btn>
      </form>
    </Panel>
  );
}

function GoalPanel({
  projectId,
  site,
}: {
  projectId: string;
  site: ReadySite;
}) {
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: (goalEvent: string | null) =>
      saveCroSettings({ data: { projectId, goalEvent } }),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: croSiteQuery(projectId).queryKey }),
  });
  return (
    <Panel labelledBy="cro-goal">
      <PanelHead id="cro-goal" title="What counts as a conversion" />
      <div className="grid gap-2 px-[var(--o-pad)] pb-[var(--o-pad)] text-[13px]">
        <p>
          Counting visits with:{" "}
          <b className="font-medium">
            {site.goals.join(", ") || "nothing yet"}
          </b>
        </p>
        <select
          className="o-input max-w-[320px]"
          aria-label="Conversion event"
          value={site.setup.goalEvent ?? ""}
          disabled={save.isPending}
          onChange={(event) => save.mutate(event.target.value || null)}
        >
          <option value="">
            {site.siteType === "ecommerce"
              ? "Purchases"
              : "Key events from Analytics"}
          </option>
          {site.events.map((event) => (
            <option key={event} value={event}>
              {event}
            </option>
          ))}
        </select>
      </div>
    </Panel>
  );
}

/** Sources that would make the diagnosis sharper and aren't there yet. */
function Missing({ projectId, site }: { projectId: string; site: ReadySite }) {
  const gaps = [
    ...(!site.setup.clarity.connected
      ? [
          "Microsoft Clarity: dead clicks, angry clicks, scroll depth and errors.",
        ]
      : site.setup.clarity.error
        ? [`Microsoft Clarity: ${site.setup.clarity.error}`]
        : []),
    ...(!site.seen.sections
      ? [
          "The section script: which section people stop at, which buttons they press and the form field they give up on.",
        ]
      : []),
    ...(!site.seen.adQueries
      ? [
          "Google Ads linked to Analytics: which paid searches land on the wrong page.",
        ]
      : []),
    ...(site.siteType === "ecommerce" && !site.seen.marketPrices
      ? [
          "Market prices: Google shows them in Merchant Center for products with a GTIN.",
        ]
      : []),
  ];
  if (gaps.length === 0) return null;
  return (
    <Panel labelledBy="cro-missing">
      <PanelHead id="cro-missing" title="What we can't see yet" />
      <div className="grid gap-3 px-[var(--o-pad)] pb-[var(--o-pad)] text-[13px]">
        <ul className="grid gap-1 text-[var(--o-ink-2)]">
          {gaps.map((gap) => (
            <li key={gap}>- {gap}</li>
          ))}
        </ul>
        <div>
          <Link
            to="/p/$projectId/settings/integrations"
            params={{ projectId }}
            className={btnClass("secondary", "sm")}
          >
            Set these up
          </Link>
        </div>
      </div>
    </Panel>
  );
}
