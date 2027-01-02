import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { FileMagnifyingGlassIcon, WarningIcon } from "@phosphor-icons/react";
import {
  Btn,
  DataGrid,
  PageFrame,
  PageHead,
  Panel,
  PanelHead,
  SectionMessage,
  type GridColumn,
} from "@/client/components/optic";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { int, pct, rate } from "@/shared/cro/stats";
import { inUnits, STAYED } from "@/shared/cro/unit";
import { CauseList } from "./CauseList";
import { FilterBar } from "./FilterBar";
import { croPageQuery, type CroSearch, type PageResult } from "./queries";
import { Queries, Sections } from "./PageTables";
import { RivalsPanel } from "./RivalsPanel";

/** One page's conversions: causes, then what each is based on. */
export function PageDiagnosis({
  projectId,
  page,
  search,
}: {
  projectId: string;
  page: string;
  search: CroSearch;
}) {
  const [adText, setAdText] = useState<string | null>(null);
  const query = useQuery({
    ...croPageQuery(projectId, page, adText, search),
    // The ad check and the filters refetch; keep the page on screen meanwhile.
    placeholderData: keepPreviousData,
  });
  const data = query.data;
  return (
    <PageFrame
      head={
        <PageHead
          title={data?.path ?? page}
          parent={
            <Link
              to="/p/$projectId/conversions"
              params={{ projectId }}
              search={{ ...search, page: undefined }}
              className="o-crumb-link"
            >
              Conversions
            </Link>
          }
        />
      }
    >
      <div className="grid grid-cols-1 gap-4">
        <div className="px-[var(--o-pad)]">
          <FilterBar
            projectId={projectId}
            search={search}
            countries={[]}
            sources={data?.sourceNames ?? []}
          />
        </div>
        {query.isPending ? (
          <Panel>
            <SectionMessage
              icon={FileMagnifyingGlassIcon}
              size="page"
              title="Reading the page"
            >
              Checking who comes, what they expected, what they see and where
              they stop.
            </SectionMessage>
          </Panel>
        ) : null}
        {query.isError ? (
          <Panel>
            <SectionMessage
              icon={WarningIcon}
              tone="warn"
              title="This page couldn't be diagnosed"
            >
              {getStandardErrorMessage(query.error)}
            </SectionMessage>
          </Panel>
        ) : null}
        {data ? (
          <>
            <Summary data={data} />
            <Path data={data} />
            <CauseList
              projectId={projectId}
              days={data.view.days}
              causes={data.causes}
              siteUrl={
                data.live.ok ? data.live.read.url : "https://example.com"
              }
              title="Why this page doesn't convert"
              unread={data.problem !== null || !data.live.ok}
              empty={
                data.problem !== null || !data.live.ok
                  ? "Something above couldn't be read, so this isn't an all-clear."
                  : "Nothing we can measure points to a problem here. Rival pages or an ad's text below may show more."
              }
            />
            <AdCheck
              pending={query.isFetching && adText !== null}
              onCheck={setAdText}
            />
            <RivalsPanel projectId={projectId} page={page} data={data} />
            {data.queries.length > 0 ? <Queries rows={data.queries} /> : null}
            <Sections data={data} />
          </>
        ) : null}
      </div>
    </PageFrame>
  );
}

const ANSWER = {
  page: "It's the page. Visitors from every source get less far here than they should.",
  match:
    "It's the match. The page works for others, but not for the people one source sends.",
  fine: "It's neither. Visitors here do about as well as they should.",
  too_little_data: "Too few visits to tell the page and the traffic apart yet.",
} as const;

function Summary({ data }: { data: PageResult }) {
  const { verdict, unit } = data;
  const by = verdict?.by === "stayed" ? STAYED : unit;
  const rated = (s: PageResult["sources"][number]) =>
    verdict?.by === "stayed"
      ? s.engaged
      : unit.kind === "micro"
        ? s.micro
        : s.conversions;
  return (
    <Panel labelledBy="cro-verdict">
      <PanelHead id="cro-verdict" title="Page or traffic?" />
      <div className="grid gap-2 px-[var(--o-pad)] pb-[var(--o-pad)] text-[13px]">
        <p className="text-[15px]">
          {verdict
            ? ANSWER[verdict.verdict]
            : (data.problem?.message ?? ANSWER.too_little_data)}
        </p>
        {verdict ? (
          <p className="text-[var(--o-ink-2)]">
            {inUnits(verdict.conversions, by)} out of {int(verdict.sessions)}{" "}
            visits
            {verdict.expected >= 1
              ? `. With these visitors it should be about ${int(verdict.expected)}`
              : ""}
            .
          </p>
        ) : null}
        {data.sources.length > 0 ? (
          <ul className="grid gap-1 text-[var(--o-ink-2)]">
            {data.sources.slice(0, 6).map((s) => (
              <li key={s.source}>
                {s.source}: {int(s.sessions)} visits, {inUnits(rated(s), by)}
              </li>
            ))}
          </ul>
        ) : null}
        {!data.live.ok ? (
          <p role="status">
            The live page couldn&rsquo;t be read, so its words, price and
            buttons aren&rsquo;t checked. {data.live.reason}
          </p>
        ) : null}
      </div>
    </Panel>
  );
}

const STEP_COLUMNS: GridColumn<PageResult["steps"][number]>[] = [
  {
    id: "step",
    header: "Visits that start here",
    width: "minmax(150px, 1fr)",
    cell: (s) => s.label,
  },
  {
    id: "here",
    header: "Here",
    width: "80px",
    align: "end",
    cell: (s) => int(s.here),
  },
];

/** How far visits that start here get, and where they go next. */
function Path({ data }: { data: PageResult }) {
  const [start] = data.steps;
  if (!start) return null;
  const columns: typeof STEP_COLUMNS = [
    ...STEP_COLUMNS,
    {
      id: "share",
      header: "Share",
      width: "80px",
      align: "end",
      cell: (s) => pct(rate(s.here, start.here)),
    },
    {
      id: "site",
      header: "Whole site",
      width: "92px",
      align: "end",
      cell: (s) => pct(rate(s.site, start.site)),
    },
  ];
  return (
    <Panel labelledBy="cro-path">
      <PanelHead id="cro-path" title="How far they get" />
      <DataGrid
        label="Steps from this page"
        columns={columns}
        rows={data.steps}
        getRowId={(s) => s.event}
      />
      <div className="grid gap-1 px-[var(--o-pad)] py-4 text-[13px]">
        <b className="font-medium">Where they go next</b>
        {data.next.length === 0 ? (
          <span className="text-[var(--o-ink-2)]">
            No visit went on to another page.
          </span>
        ) : (
          data.next.map((n) => (
            <span key={n.page} className="break-words text-[var(--o-ink-2)]">
              {n.page}: {int(n.views)}
            </span>
          ))
        )}
      </div>
    </Panel>
  );
}

function AdCheck({
  pending,
  onCheck,
}: {
  pending: boolean;
  onCheck: (text: string) => void;
}) {
  const [text, setText] = useState("");
  return (
    <Panel labelledBy="cro-ad">
      <PanelHead id="cro-ad" title="Does the page keep the ad's promise?" />
      <form
        className="grid gap-2 px-[var(--o-pad)] pb-[var(--o-pad)]"
        onSubmit={(event) => {
          event.preventDefault();
          if (text.trim()) onCheck(text.trim());
        }}
      >
        <textarea
          className="o-input min-h-[72px]"
          data-slot="textarea"
          value={text}
          maxLength={1500}
          onChange={(event) => setText(event.target.value)}
          placeholder="Paste the ad's headline and text"
          aria-label="Ad text"
        />
        <div>
          <Btn type="submit" pending={pending} disabled={text.trim() === ""}>
            Check against the page
          </Btn>
        </div>
      </form>
    </Panel>
  );
}
