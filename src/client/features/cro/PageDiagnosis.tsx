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
import type { SectionRow } from "@/shared/cro/sections";
import { CauseList } from "./CauseList";
import { croPageQuery, type PageResult } from "./queries";
import { RivalsPanel } from "./RivalsPanel";

/** One page's conversions: causes, then what each is based on. */
export function PageDiagnosis({
  projectId,
  page,
}: {
  projectId: string;
  page: string;
}) {
  const [adText, setAdText] = useState<string | null>(null);
  const query = useQuery({
    ...croPageQuery(projectId, page, adText),
    // The ad check refetches; keep the page on screen meanwhile.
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
              search={{}}
              className="o-crumb-link"
            >
              Conversions
            </Link>
          }
        />
      }
    >
      <div className="grid gap-4">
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
            <CauseList
              projectId={projectId}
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
  page: "It's the page. Visitors from every source convert less here than they should.",
  match:
    "It's the match. The page works for others, but not for the people one source sends.",
  fine: "It's neither. The page brings about what its visitors should.",
  too_little_data: "Too few visits to tell the page and the traffic apart yet.",
} as const;

function Summary({ data }: { data: PageResult }) {
  const { verdict } = data;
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
            {int(verdict.conversions)} conversions from {int(verdict.sessions)}{" "}
            visits
            {verdict.expected >= 1
              ? `. With these visitors it should bring about ${int(verdict.expected)}`
              : ""}
            .
          </p>
        ) : null}
        {data.sources.length > 0 ? (
          <ul className="grid gap-1 text-[var(--o-ink-2)]">
            {data.sources.slice(0, 6).map((s) => (
              <li key={s.source}>
                {s.source}: {int(s.sessions)} visits,{" "}
                {pct(rate(s.conversions, s.sessions))} convert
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

const FIT = { good: "Yes", weak: "Too late", poor: "No" } as const;
type QueryRow = PageResult["queries"][number];
const QUERY_COLUMNS: GridColumn<QueryRow>[] = [
  {
    id: "query",
    header: "Search",
    width: "minmax(150px, 1fr)",
    cell: (q) => (
      <span className="truncate" title={q.query}>
        {q.query}
      </span>
    ),
  },
  {
    id: "from",
    header: "From",
    width: "80px",
    hideBelow: 560,
    cell: (q) => (q.from === "ad" ? "Ad" : "Google"),
  },
  {
    id: "visits",
    header: "Visits",
    width: "72px",
    align: "end",
    cell: (q) => int(q.sessions),
  },
  {
    id: "fit",
    header: "Answered?",
    width: "96px",
    cell: (q) => FIT[q.fit],
  },
  {
    id: "why",
    header: "Why",
    width: "minmax(160px, 1.4fr)",
    hideBelow: 700,
    cell: (q) => (
      <span className="truncate" title={q.reason ?? undefined}>
        {q.reason ?? ""}
      </span>
    ),
  },
];

function Queries({ rows }: { rows: QueryRow[] }) {
  return (
    <Panel labelledBy="cro-page-queries">
      <PanelHead
        id="cro-page-queries"
        title="Does the page answer the search?"
        count={rows.length}
      />
      <DataGrid
        label="Searches that lead here"
        columns={QUERY_COLUMNS}
        rows={rows}
        getRowId={(q) => `${q.from}:${q.query}`}
      />
    </Panel>
  );
}

const SECTION_COLUMNS: GridColumn<SectionRow>[] = [
  {
    id: "name",
    header: "Section",
    width: "minmax(150px, 1fr)",
    cell: (s) => (
      <span className="truncate" title={s.name}>
        {s.name}
      </span>
    ),
  },
  {
    id: "reach",
    header: "Reach it",
    width: "84px",
    align: "end",
    cell: (s) => pct(s.reach),
  },
  {
    id: "left",
    header: "Leave here",
    width: "92px",
    align: "end",
    cell: (s) => pct(s.left),
  },
  {
    id: "seconds",
    header: "Time",
    width: "72px",
    align: "end",
    hideBelow: 480,
    cell: (s) => (s.seconds === null ? "-" : `${Math.round(s.seconds)} s`),
  },
];

function Sections({ data }: { data: PageResult }) {
  const { sections } = data;
  return (
    <Panel labelledBy="cro-sections">
      <PanelHead
        id="cro-sections"
        title="Which sections hold them"
        count={sections?.sections.length}
      />
      {sections ? (
        <>
          <DataGrid
            label="Sections"
            columns={SECTION_COLUMNS}
            rows={sections.sections}
            getRowId={(s) => s.name}
          />
          <div className="grid gap-1 px-[var(--o-pad)] py-4 text-[13px]">
            <b className="font-medium">What they press</b>
            {sections.clicks.slice(0, 8).map((c) => (
              <span key={c.name} className="text-[var(--o-ink-2)]">
                {c.name}: {pct(c.share)} of visits
              </span>
            ))}
          </div>
        </>
      ) : (
        <p className="px-[var(--o-pad)] pb-[var(--o-pad)] text-[13px] text-[var(--o-ink-2)]">
          Nothing tracked here yet. It needs the section script from
          Integrations and about 50 visits to this page.
        </p>
      )}
    </Panel>
  );
}
