import {
  DataGrid,
  Panel,
  PanelHead,
  type GridColumn,
} from "@/client/components/optic";
import type { SectionRow } from "@/shared/cro/sections";
import { int, pct } from "@/shared/cro/stats";
import type { PageResult } from "./queries";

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

export function Queries({ rows }: { rows: QueryRow[] }) {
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

export function Sections({ data }: { data: PageResult }) {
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
