import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircleIcon, WarningIcon } from "@phosphor-icons/react";
import { Panel, PanelHead, SectionMessage } from "@/client/components/optic";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { mergeDays, type PageChange } from "@/shared/page-deep-dive/analysis";
import { pageKey } from "@/shared/page-key";
import type { getPageInsights } from "@/serverFunctions/seoLab";
import { PageDeepDiveChart } from "./PageDeepDiveChart";
import {
  AudienceTable,
  Funnel,
  ReferrerKinds,
  VisitTable,
} from "./PageDeepDiveParts";
import { PageDeepDiveSummary } from "./PageDeepDiveSummary";
import { PageInternalFlow, type TitleMap } from "./PageInternalFlow";
import { findingsOf, funnelOf } from "./pageDeepDiveModel";
import {
  pageJourneyQuery,
  pageListQuery,
  pageTrafficQuery,
} from "./seoLabQueries";

type Detail = Awaited<ReturnType<typeof getPageInsights>>;

const NOTE_LENGTH = 90;
const shorten = (text: string) =>
  text.length > NOTE_LENGTH ? `${text.slice(0, NOTE_LENGTH - 1)}…` : text;

function notesOf(page: Detail): PageChange[] {
  return [
    ...page.changes.map((c) => ({
      date: c.changeDate,
      label: shorten(c.summary),
      scope: "page" as const,
    })),
    ...page.siteWideChanges.map((c) => ({
      date: c.changeDate,
      label: shorten(`Site-wide: ${c.summary}`),
      scope: "site" as const,
    })),
  ];
}

function useTitles(projectId: string): TitleMap {
  const list = useQuery(pageListQuery(projectId));
  return useMemo(
    () =>
      new Map(
        (list.data?.pages ?? []).flatMap((p) => {
          const key = pageKey(p.url);
          return key
            ? [[key, { url: p.url, title: p.title, views: p.ga?.views ?? 0 }]]
            : [];
        }),
      ),
    [list.data],
  );
}

/**
 * The whole story of one page: how it shows up in search, who arrives and how,
 * what they do, who sends them, and where they go next. Each source stands on
 * its own, so a missing one only blanks its own part.
 */
export function PageDeepDive({
  projectId,
  url,
  page,
}: {
  projectId: string;
  url: string;
  page: Detail;
}) {
  const [days, setDays] = useState<28 | 90>(90);
  const traffic = useQuery(pageTrafficQuery(projectId, url, days));
  const journey = useQuery(pageJourneyQuery(projectId, url, days));
  const titles = useTitles(projectId);
  const data = traffic.data;
  const flow = journey.data?.data ?? null;
  const daily = useMemo(
    () => mergeDays(data?.search.daily ?? [], data?.ga.data?.daily ?? []),
    [data],
  );
  const notes = useMemo(() => notesOf(page), [page]);
  const funnel = funnelOf(data);
  const says = findingsOf(data, flow);

  if (traffic.isError) {
    return (
      <Panel>
        <SectionMessage
          icon={WarningIcon}
          tone="warn"
          title="The page's numbers couldn't load"
        >
          {getStandardErrorMessage(traffic.error)}
        </SectionMessage>
      </Panel>
    );
  }
  const ga = data?.ga.data ?? null;
  return (
    <>
      <PageDeepDiveSummary traffic={data} days={days} onDays={setDays} />
      {says.length > 0 ? (
        <Panel labelledBy="deep-findings">
          <PanelHead
            id="deep-findings"
            title="What the numbers say"
            count={says.length}
          />
          <ul className="grid gap-2">
            {says.map((f) => (
              <li key={f.title}>
                <SectionMessage
                  icon={f.tone === "good" ? CheckCircleIcon : WarningIcon}
                  tone={f.tone === "good" ? "ok" : "warn"}
                  title={f.title}
                >
                  {f.detail}
                </SectionMessage>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
      <PageDeepDiveChart
        days={daily}
        notes={notes}
        loading={traffic.isPending}
      />
      {funnel.length >= 2 ? <Funnel steps={funnel} /> : null}
      <Panel labelledBy="deep-arrivals">
        <PanelHead id="deep-arrivals" title="How people reach this page" />
        {journey.isPending ? (
          <p className="o-hint">Reading Analytics…</p>
        ) : null}
        {journey.data?.status.state === "error" ? (
          <p className="o-hint">{journey.data.status.message}</p>
        ) : null}
        {flow ? <ReferrerKinds summary={flow.referrers} /> : null}
        {ga ? (
          <>
            <VisitTable
              title="Visits that start on this page, by channel."
              firstColumn="Channel"
              rows={ga.channels}
            />
            <VisitTable
              title="The same visits, by source and medium."
              firstColumn="Source / medium"
              rows={ga.sources}
            />
          </>
        ) : null}
      </Panel>
      {flow ? (
        <>
          <PageInternalFlow
            projectId={projectId}
            url={url}
            referrers={flow.referrers}
            onward={flow.onward}
            titles={titles}
          />
          <Panel labelledBy="deep-audience">
            <PanelHead id="deep-audience" title="Who is reading it" />
            <AudienceTable
              title="By device: page views, share, time per person, leads."
              rows={flow.devices}
            />
            <AudienceTable
              title="New and returning visitors."
              rows={flow.returning}
            />
            <AudienceTable title="Top countries." rows={flow.countries} />
          </Panel>
        </>
      ) : null}
    </>
  );
}
