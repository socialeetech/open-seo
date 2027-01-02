import { useState } from "react";
import {
  keepPreviousData,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChartLineIcon, FunnelIcon, WarningIcon } from "@phosphor-icons/react";
import {
  btnClass,
  PageFrame,
  PageHead,
  Panel,
  SectionMessage,
  Seg,
} from "@/client/components/optic";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { saveCroSettings } from "@/serverFunctions/cro";
import { offerCauses } from "@/shared/cro/insights";
import { rankCauses } from "@/shared/cro/rank";
import type { SiteType } from "@/shared/cro/types";
import { CauseList } from "./CauseList";
import { FilterBar } from "./FilterBar";
import {
  croSiteKey,
  croOfferQuery,
  croSiteQuery,
  type CroSearch,
  type ReadySite,
} from "./queries";
import { GoalPanel, Missing, OpenPage, WhoPanel } from "./SitePanels";
import { BehaviourTable, PaidTable, ProductsTable } from "./DetailTables";
import {
  CountriesTable,
  FunnelPanel,
  PagesTable,
  SourcesTable,
} from "./SiteTables";

const VIEWS = [
  { value: "causes", label: "Causes" },
  { value: "traffic", label: "Traffic" },
  { value: "behaviour", label: "Behaviour" },
] as const;
type View = (typeof VIEWS)[number]["value"];

/** Why visitors don't convert: causes first, the numbers behind them after. */
export function ConversionsPage({
  projectId,
  search,
}: {
  projectId: string;
  search: CroSearch;
}) {
  const query = useQuery({
    ...croSiteQuery(projectId, search),
    // Another filter keeps the old numbers up, faded, until the new ones land.
    placeholderData: keepPreviousData,
  });
  const site = query.data;
  return (
    <PageFrame
      head={
        <PageHead
          title="Conversions"
          description="Where visitors get lost, why, and what it costs you."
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
      <div className="grid grid-cols-1 gap-4">
        <div className="px-[var(--o-pad)]">
          <FilterBar
            projectId={projectId}
            search={search}
            countries={
              site?.ready
                ? site.audience.countries.slice(0, 8).map((c) => c.name)
                : []
            }
            sources={
              site?.ready ? site.audience.sources.map((x) => x.name) : []
            }
          />
        </div>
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
        {site?.ready ? (
          <div
            className="grid grid-cols-1 gap-4 transition-opacity"
            style={{ opacity: query.isPlaceholderData ? 0.5 : 1 }}
            aria-busy={query.isPlaceholderData}
          >
            <Ready projectId={projectId} site={site} search={search} />
          </div>
        ) : null}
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
      client.invalidateQueries({ queryKey: croSiteKey(projectId) }),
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

function Ready({
  projectId,
  site,
  search,
}: {
  projectId: string;
  site: ReadySite;
  search: CroSearch;
}) {
  const [view, setView] = useState<View>("causes");
  const siteUrl = `https://${site.setup.domain}`;
  const offers = useQueries({
    queries: site.busiest.map((page) => croOfferQuery(projectId, page)),
  });
  const reads = offers.flatMap(({ data }, i) => {
    const page = site.busiest[i];
    return data && page ? [{ page, read: data }] : [];
  });
  const causes = rankCauses([
    ...site.causes,
    ...offerCauses(site.siteType, reads),
  ]);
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
          <WhoPanel site={site} />
          <FunnelPanel steps={site.steps} days={site.view.days} />
          <CauseList
            projectId={projectId}
            causes={causes}
            reading={offers.some((offer) => offer.isPending)}
            siteUrl={siteUrl}
            openPages={search}
            days={site.view.days}
            empty="Every step, device, page and source holds up, or there are too few visits to tell. Open a page below to look closer."
          />
          <OpenPage
            projectId={projectId}
            domain={site.setup.domain}
            search={search}
          />
          <GoalPanel projectId={projectId} site={site} />
          <Missing projectId={projectId} site={site} />
        </>
      ) : null}
      {view === "traffic" ? (
        <>
          <SourcesTable steps={site.steps} sources={site.sources} />
          <PagesTable
            id="cro-kinds"
            title="By kind of page"
            pages={site.kinds}
            unit={site.unit}
          />
          <PagesTable
            id="cro-pages"
            title="Is it the page or the traffic?"
            pages={site.pages}
            unit={site.unit}
            open={{ projectId, search }}
          />
          <CountriesTable countries={site.audience.countries} />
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
