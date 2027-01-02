import { Link } from "@tanstack/react-router";
import {
  DataGrid,
  Panel,
  PanelHead,
  type GridColumn,
} from "@/client/components/optic";
import { int, pct, rate } from "@/shared/cro/stats";
import type { Country } from "@/shared/cro/audience";
import type { FunnelStep, SourceFunnel } from "@/shared/cro/types";
import { type JudgedPage, type Unit } from "@/shared/cro/unit";
import { number } from "./numberColumn";
import type { CroSearch } from "./queries";

/** Visits by step, with the share that goes on from the step before. */
export function FunnelPanel({
  steps,
  days,
}: {
  steps: FunnelStep[];
  days: number;
}) {
  const top = steps[0]?.total ?? 0;
  return (
    <Panel labelledBy="cro-funnel">
      <PanelHead id="cro-funnel" title="Where visits end" />
      <ol className="grid gap-3 px-[var(--o-pad)] pb-[var(--o-pad)] text-[13px]">
        {steps.map((step, i) => {
          const before = steps[i - 1];
          // "Buy now" skips the cart, so a later step can hold more visits.
          const share = (value: number, whole: number | undefined) =>
            whole && value > whole ? "over 100%" : pct(rate(value, whole ?? 0));
          return (
            <li key={step.event} className="grid gap-1">
              <div className="flex flex-wrap justify-between gap-x-4">
                <b className="font-medium">{step.label}</b>
                <span className="tabular-nums">
                  {int(step.total)} visits
                  {before ? `, ${share(step.total, before.total)} go on` : ""}
                </span>
              </div>
              <div className="h-2 rounded-[4px] bg-[var(--o-line)]" aria-hidden>
                <div
                  className="h-2 rounded-[4px] bg-[var(--o-bar-on)]"
                  style={{
                    width: `${Math.max(1, (rate(step.total, top) ?? 0) * 100)}%`,
                  }}
                />
              </div>
              {before ? (
                <span className="text-[12px] text-[var(--o-ink-2)]">
                  Phone {share(step.mobile, before.mobile)}, desktop{" "}
                  {share(step.desktop, before.desktop)}. The {days} days before:{" "}
                  {share(step.previous, before.previous)}.
                </span>
              ) : null}
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}

const VERDICT: Record<JudgedPage["verdict"], string> = {
  page: "The page",
  match: "The match",
  fine: "Holds up",
  too_little_data: "Too few visits",
};

/** Which pages lose people, and whether the page or the traffic is to blame. */
export function PagesTable({
  id,
  title,
  pages,
  unit,
  open,
}: {
  id: string;
  title: string;
  pages: JudgedPage[];
  unit: Unit;
  /** Links each page to its own diagnosis, with the same filters. */
  open?: { projectId: string; search: CroSearch };
}) {
  const columns: GridColumn<JudgedPage>[] = [
    {
      id: "page",
      header: open ? "Landing page" : "Landing on",
      width: "minmax(100px, 1fr)",
      cell: (p) =>
        open ? (
          <Link
            to="/p/$projectId/conversions"
            params={{ projectId: open.projectId }}
            search={{ ...open.search, page: p.page }}
            className="truncate underline"
            title={p.page}
          >
            {p.page}
          </Link>
        ) : (
          p.page
        ),
    },
    {
      ...number("sessions", "Visits", "64px"),
      cell: (p) => int(p.sessions),
    },
    {
      ...number("got", "Got", "52px"),
      help: `How many ${unit.many}, or visits that stayed where that is too rare.`,
      cell: (p) => int(p.conversions),
    },
    {
      ...number("expected", "Should be", "84px"),
      hideBelow: 560,
      help: "With this page's own mix of visitors, at the site's usual rate for each source.",
      cell: (p) => (p.expected >= 1 ? int(p.expected) : "-"),
    },
    {
      id: "by",
      header: "Judged by",
      width: "130px",
      hideBelow: 700,
      cell: (p) => (p.by === "stayed" ? "staying" : unit.many),
    },
    {
      id: "verdict",
      header: "What's wrong",
      width: "minmax(92px, 200px)",
      cell: (p) =>
        p.source
          ? `${VERDICT.match} with ${p.source.name}`
          : VERDICT[p.verdict],
    },
  ];
  return (
    <Panel labelledBy={id}>
      <PanelHead id={id} title={title} count={pages.length} />
      <DataGrid
        label={title}
        columns={columns}
        rows={pages}
        getRowId={(p) => p.page}
      />
    </Panel>
  );
}

/** Every source through the same funnel. */
export function SourcesTable({
  steps,
  sources,
}: {
  steps: FunnelStep[];
  sources: SourceFunnel[];
}) {
  const earns = sources.some((s) => s.revenue > 0);
  const columns: GridColumn<SourceFunnel>[] = [
    {
      id: "source",
      header: "Source",
      width: "minmax(96px, 1fr)",
      cell: (s) => s.source,
    },
    {
      ...number("sessions", "Visits", "64px"),
      cell: (s) => int(s.sessions),
    },
    {
      ...number("stayed", "Stayed", "66px"),
      help: "Visits over 10 seconds, with two pages or with a key event.",
      cell: (s) => pct(rate(s.engaged, s.sessions)),
    },
    ...steps.slice(1).map((step, i, all) => ({
      ...number(
        step.event,
        step.label,
        i === all.length - 1 ? "84px" : "118px",
      ),
      hideBelow: i === all.length - 1 ? undefined : 760,
      cell: (s: SourceFunnel) => int(s.steps[i] ?? 0),
    })),
    ...(earns
      ? [
          {
            ...number("revenue", "Per visit", "84px"),
            help: "Sales divided by visits, in your Analytics currency.",
            hideBelow: 520,
            cell: (s: SourceFunnel) =>
              (s.sessions > 0 ? s.revenue / s.sessions : 0).toFixed(1),
          },
        ]
      : []),
  ];
  return (
    <Panel labelledBy="cro-sources">
      <PanelHead
        id="cro-sources"
        title="Where each source loses people"
        count={sources.length}
      />
      <DataGrid
        label="Sources"
        columns={columns}
        rows={sources}
        getRowId={(s) => s.source}
      />
    </Panel>
  );
}

const COUNTRY_COLUMNS: GridColumn<Country>[] = [
  {
    id: "country",
    header: "Country",
    width: "minmax(90px, 1fr)",
    cell: (c) => c.name,
  },
  { ...number("sessions", "Visits", "70px"), cell: (c) => int(c.sessions) },
  {
    ...number("stayed", "Stayed", "66px"),
    cell: (c) => pct(rate(c.engaged, c.sessions)),
  },
  {
    id: "kept",
    header: "Counted",
    width: "78px",
    cell: (c) => (c.kept ? "Yes" : "Left out"),
  },
];

export function CountriesTable({ countries }: { countries: Country[] }) {
  return (
    <Panel labelledBy="cro-countries">
      <PanelHead
        id="cro-countries"
        title="Recorded visits by country"
        count={countries.length}
      />
      <DataGrid
        label="Countries"
        columns={COUNTRY_COLUMNS}
        rows={countries}
        getRowId={(c) => c.name}
      />
    </Panel>
  );
}
