import { Link } from "@tanstack/react-router";
import {
  DataGrid,
  Panel,
  PanelHead,
  type GridColumn,
} from "@/client/components/optic";
import { int, pct, rate } from "@/shared/cro/stats";
import type { Behaviour, FunnelStep, ProductRow } from "@/shared/cro/types";
import type { PageVerdict, SourceVerdict } from "@/shared/cro/verdict";

/** Visits by step, with the share that goes on from the step before. */
export function FunnelPanel({ steps }: { steps: FunnelStep[] }) {
  const top = steps[0]?.total ?? 0;
  return (
    <Panel labelledBy="cro-funnel">
      <PanelHead id="cro-funnel" title="Where visits end" />
      <ol className="grid gap-3 px-[var(--o-pad)] pb-[var(--o-pad)] text-[13px]">
        {steps.map((step, i) => {
          const before = steps[i - 1];
          const share = (value: number, whole: number | undefined) =>
            pct(rate(value, whole ?? 0));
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
                  {share(step.desktop, before.desktop)}. The 28 days before:{" "}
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

const VERDICT: Record<PageVerdict["verdict"], string> = {
  page: "The page",
  match: "The match",
  fine: "Holds up",
  too_little_data: "Too few visits",
};

const number = (
  id: string,
  header: string,
  width = "96px",
): Omit<GridColumn<never>, "cell"> => ({ id, header, width, align: "end" });

/** Which pages lose people, and whether the page or the traffic is to blame. */
export function PagesTable({
  projectId,
  pages,
}: {
  projectId: string;
  pages: PageVerdict[];
}) {
  const columns: GridColumn<PageVerdict>[] = [
    {
      id: "page",
      header: "Landing page",
      width: "minmax(160px, 1fr)",
      cell: (p) => (
        <Link
          to="/p/$projectId/conversions"
          params={{ projectId }}
          search={{ page: p.page }}
          className="truncate underline"
          title={p.page}
        >
          {p.page}
        </Link>
      ),
    },
    { ...number("sessions", "Visits"), cell: (p) => int(p.sessions) },
    {
      ...number("conversions", "Converted"),
      cell: (p) => int(p.conversions),
    },
    {
      ...number("expected", "Should bring", "110px"),
      hideBelow: 620,
      help: "With this page's own mix of visitors, at the site's usual rate for each source.",
      cell: (p) => (p.expected >= 1 ? int(p.expected) : "-"),
    },
    {
      id: "verdict",
      header: "What's wrong",
      width: "minmax(120px, 220px)",
      cell: (p) =>
        p.source
          ? `${VERDICT.match} with ${p.source.name}`
          : VERDICT[p.verdict],
    },
  ];
  return (
    <Panel labelledBy="cro-pages">
      <PanelHead
        id="cro-pages"
        title="Is it the page or the traffic?"
        count={pages.length}
      />
      <DataGrid
        label="Landing pages"
        columns={columns}
        rows={pages}
        getRowId={(p) => p.page}
      />
    </Panel>
  );
}

const SOURCE_COLUMNS: GridColumn<SourceVerdict>[] = [
  {
    id: "source",
    header: "Source",
    width: "minmax(140px, 1fr)",
    cell: (s) => s.source,
  },
  { ...number("sessions", "Visits"), cell: (s) => int(s.sessions) },
  { ...number("conversions", "Converted"), cell: (s) => int(s.conversions) },
  {
    ...number("rate", "Rate", "80px"),
    cell: (s) => pct(rate(s.conversions, s.sessions)),
  },
];

export function SourcesTable({ sources }: { sources: SourceVerdict[] }) {
  return (
    <Panel labelledBy="cro-sources">
      <PanelHead id="cro-sources" title="By source" count={sources.length} />
      <DataGrid
        label="Traffic sources"
        columns={SOURCE_COLUMNS}
        rows={sources}
        getRowId={(s) => s.source}
      />
    </Panel>
  );
}

type Paid = {
  name: string;
  page: string;
  sessions: number;
  conversions: number;
};

export function PaidTable({
  id,
  title,
  header,
  rows,
}: {
  id: string;
  title: string;
  header: string;
  rows: Paid[];
}) {
  const columns: GridColumn<Paid>[] = [
    {
      id: "name",
      header,
      width: "minmax(150px, 1fr)",
      cell: (r) => (
        <span className="truncate" title={r.name}>
          {r.name}
        </span>
      ),
    },
    {
      id: "page",
      header: "Lands on",
      width: "minmax(120px, 1fr)",
      hideBelow: 620,
      cell: (r) => (
        <span className="truncate" title={r.page}>
          {r.page}
        </span>
      ),
    },
    { ...number("sessions", "Visits", "80px"), cell: (r) => int(r.sessions) },
    {
      ...number("conversions", "Converted"),
      cell: (r) => int(r.conversions),
    },
  ];
  return (
    <Panel labelledBy={id}>
      <PanelHead id={id} title={title} count={rows.length} />
      <DataGrid
        label={title}
        columns={columns}
        rows={rows}
        getRowId={(r) => `${r.name}\n${r.page}`}
      />
    </Panel>
  );
}

const PRODUCT_COLUMNS: GridColumn<ProductRow>[] = [
  {
    id: "name",
    header: "Product",
    width: "minmax(160px, 1fr)",
    cell: (p) => (
      <span className="truncate" title={p.name}>
        {p.name}
      </span>
    ),
  },
  { ...number("views", "Viewed", "80px"), cell: (p) => int(p.views) },
  {
    ...number("carts", "Added", "80px"),
    cell: (p) => pct(rate(p.carts, p.views)),
  },
  {
    ...number("bought", "Bought", "80px"),
    hideBelow: 560,
    cell: (p) => int(p.purchases),
  },
  {
    ...number("price", "Your price"),
    hideBelow: 620,
    cell: (p) => (p.price === null ? "-" : int(p.price)),
  },
  {
    ...number("market", "Elsewhere"),
    help: "What other shops charge for the same product, from Google Merchant Center.",
    cell: (p) => (p.marketPrice === null ? "-" : int(p.marketPrice)),
  },
];

export function ProductsTable({ products }: { products: ProductRow[] }) {
  return (
    <Panel labelledBy="cro-products">
      <PanelHead
        id="cro-products"
        title="Products people look at"
        count={products.length}
      />
      <DataGrid
        label="Products"
        columns={PRODUCT_COLUMNS}
        rows={products}
        getRowId={(p) => `${p.id}\n${p.name}`}
      />
    </Panel>
  );
}

const BEHAVIOUR_COLUMNS: GridColumn<Behaviour>[] = [
  {
    id: "page",
    header: "Page",
    width: "minmax(150px, 1fr)",
    cell: (b) => (
      <span className="truncate" title={b.page}>
        {b.page}
      </span>
    ),
  },
  { ...number("sessions", "Visits", "80px"), cell: (b) => int(b.sessions) },
  { ...number("scroll", "Scrolled", "84px"), cell: (b) => pct(b.scrollDepth) },
  {
    ...number("dead", "Dead clicks"),
    help: "Visits where someone clicked something that does nothing.",
    cell: (b) => pct(b.dead),
  },
  {
    ...number("rage", "Angry clicks", "100px"),
    hideBelow: 620,
    help: "Visits with fast repeated clicks on one spot.",
    cell: (b) => pct(b.rage),
  },
  {
    ...number("back", "Went back"),
    hideBelow: 700,
    help: "Visits that went straight back to the page before.",
    cell: (b) => pct(b.quickBack),
  },
  {
    ...number("errors", "Errors", "80px"),
    hideBelow: 780,
    help: "Visits that hit a script error.",
    cell: (b) => pct(b.scriptError),
  },
];

export function BehaviourTable({ rows }: { rows: Behaviour[] }) {
  return (
    <Panel labelledBy="cro-behaviour">
      <PanelHead
        id="cro-behaviour"
        title="What Clarity sees"
        count={rows.length}
      />
      <DataGrid
        label="Behaviour by page"
        columns={BEHAVIOUR_COLUMNS}
        rows={rows}
        getRowId={(b) => b.page}
      />
    </Panel>
  );
}
