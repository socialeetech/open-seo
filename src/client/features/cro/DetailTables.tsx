import {
  DataGrid,
  Panel,
  PanelHead,
  type GridColumn,
} from "@/client/components/optic";
import { int, pct, rate } from "@/shared/cro/stats";
import type { Behaviour, ProductRow } from "@/shared/cro/types";
import { number } from "./numberColumn";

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
    width: "minmax(100px, 1fr)",
    cell: (p) => (
      <span className="truncate" title={p.name}>
        {p.name}
      </span>
    ),
  },
  { ...number("views", "Viewed", "62px"), cell: (p) => int(p.views) },
  {
    ...number("carts", "Added", "62px"),
    cell: (p) => pct(rate(p.carts, p.views)),
  },
  {
    ...number("bought", "Bought", "62px"),
    hideBelow: 560,
    cell: (p) => int(p.purchases),
  },
  {
    ...number("price", "Your price"),
    hideBelow: 620,
    cell: (p) => (p.price === null ? "-" : int(p.price)),
  },
  {
    ...number("market", "Elsewhere", "78px"),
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
    width: "minmax(96px, 1fr)",
    cell: (b) => (
      <span className="truncate" title={b.page}>
        {b.page}
      </span>
    ),
  },
  { ...number("sessions", "Visits", "58px"), cell: (b) => int(b.sessions) },
  { ...number("scroll", "Scrolled", "70px"), cell: (b) => pct(b.scrollDepth) },
  {
    ...number("dead", "Dead clicks", "84px"),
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
