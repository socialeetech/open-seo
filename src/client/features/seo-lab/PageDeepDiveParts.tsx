import { fmtInt, Panel, PanelHead } from "@/client/components/optic";
import type { FunnelStep } from "@/shared/page-deep-dive/analysis";
import {
  KIND_LABELS,
  type ReferrerSummary,
} from "@/shared/page-deep-dive/referrers";
import { formatSeconds } from "./pageLabels";

export const pct = (value: number | null | undefined) =>
  value === null || value === undefined ? "-" : `${Math.round(value * 100)}%`;

export function Tile({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="grid gap-0.5 rounded-lg border border-[var(--o-line)] px-3 py-2.5">
      <span className="text-[12px] text-[var(--o-ink-2)]">{label}</span>
      <b className="text-[18px] font-semibold tabular-nums">{value}</b>
      {hint ? (
        <span className="text-[11px] text-[var(--o-ink-3)]">{hint}</span>
      ) : null}
    </div>
  );
}

export function TileGrid({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
      {children}
    </div>
  );
}

/** A thin bar showing a share of the whole. */
export function ShareBar({ share }: { share: number }) {
  return (
    <span className="block h-1.5 w-full rounded-full bg-[var(--o-line)]">
      <span
        className="block h-1.5 rounded-full bg-[var(--sp-clicks,var(--o-ink-2))]"
        style={{ width: `${Math.max(2, Math.min(100, share * 100))}%` }}
      />
    </span>
  );
}

export function Funnel({ steps }: { steps: FunnelStep[] }) {
  const top = Math.max(1, ...steps.map((s) => s.value));
  return (
    <Panel labelledBy="deep-funnel">
      <PanelHead id="deep-funnel" title="From search result to lead" />
      <p className="o-hint">
        Search Console and Analytics cover the same days. Visits are the ones
        that came from organic search and began on this page. The step with the
        sharpest drop is where to work first.
      </p>
      <ol className="grid gap-2">
        {steps.map((step) => (
          <li key={step.key} className="grid gap-1">
            <div className="flex items-baseline justify-between gap-3 text-[13px]">
              <span>{step.label}</span>
              <span className="tabular-nums">
                <b>{fmtInt(step.value)}</b>
                {step.rate !== null ? (
                  <span className="ml-2 text-[var(--o-ink-2)]">
                    {`${pct(step.rate)} ${step.rateLabel ?? ""}`}
                  </span>
                ) : null}
              </span>
            </div>
            <ShareBar share={step.value / top} />
          </li>
        ))}
      </ol>
    </Panel>
  );
}

type Split = {
  name: string;
  sessions: number;
  share: number;
  engagementRate: number | null;
  avgSeconds: number | null;
  keyEvents: number;
};

export function VisitTable({
  title,
  firstColumn,
  rows,
}: {
  title: string;
  firstColumn: string;
  rows: Split[];
}) {
  if (rows.length === 0) return null;
  return (
    <div className="overflow-x-auto">
      <p className="o-hint">{title}</p>
      <table className="w-full min-w-[560px] text-[13px]">
        <thead className="text-left text-[12px] text-[var(--o-ink-2)]">
          <tr>
            <th className="py-2 pr-3 font-medium">{firstColumn}</th>
            <th className="py-2 pr-3 text-right font-medium">Visits</th>
            <th className="py-2 pr-3 text-right font-medium">Share</th>
            <th className="py-2 pr-3 text-right font-medium">Stayed</th>
            <th className="py-2 pr-3 text-right font-medium">Avg time</th>
            <th className="py-2 text-right font-medium">Leads</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name}>
              <td className="py-1.5 pr-3">{row.name}</td>
              <td className="py-1.5 pr-3 text-right tabular-nums">
                {fmtInt(row.sessions)}
              </td>
              <td className="py-1.5 pr-3 text-right tabular-nums">
                {pct(row.share)}
              </td>
              <td className="py-1.5 pr-3 text-right tabular-nums">
                {pct(row.engagementRate)}
              </td>
              <td className="py-1.5 pr-3 text-right tabular-nums">
                {formatSeconds(row.avgSeconds)}
              </td>
              <td className="py-1.5 text-right tabular-nums">
                {fmtInt(row.keyEvents)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ReferrerKinds({ summary }: { summary: ReferrerSummary }) {
  if (summary.total === 0) return null;
  return (
    <div className="grid gap-2">
      <p className="o-hint">
        Where people were just before they saw this page (all page views, not
        only first visits):
      </p>
      <ul className="grid gap-2">
        {summary.byKind.map((item) => (
          <li key={item.kind} className="grid gap-1">
            <div className="flex justify-between gap-3 text-[13px]">
              <span>{KIND_LABELS[item.kind]}</span>
              <span className="tabular-nums">
                {`${fmtInt(item.views)} (${pct(item.share)})`}
              </span>
            </div>
            <ShareBar share={item.share} />
          </li>
        ))}
      </ul>
      {summary.outside.length > 0 ? (
        <p className="o-hint">
          {`Outside sites: ${summary.outside
            .slice(0, 8)
            .map((o) => `${o.host} (${fmtInt(o.views)})`)
            .join(", ")}.`}
        </p>
      ) : null}
    </div>
  );
}

type Person = {
  name: string;
  views: number;
  users: number;
  avgSeconds: number | null;
  keyEvents: number;
};

export function AudienceTable({
  title,
  rows,
}: {
  title: string;
  rows: Person[];
}) {
  if (rows.length === 0) return null;
  const total = rows.reduce((sum, row) => sum + row.views, 0);
  return (
    <div className="overflow-x-auto">
      <p className="o-hint">{title}</p>
      <table className="w-full min-w-[420px] text-[13px]">
        <tbody>
          {rows.map((row) => (
            <tr key={row.name}>
              <td className="py-1.5 pr-3">{row.name}</td>
              <td className="py-1.5 pr-3 text-right tabular-nums">
                {fmtInt(row.views)}
              </td>
              <td className="py-1.5 pr-3 text-right tabular-nums">
                {pct(total > 0 ? row.views / total : 0)}
              </td>
              <td className="py-1.5 pr-3 text-right tabular-nums">
                {formatSeconds(row.avgSeconds)}
              </td>
              <td className="py-1.5 text-right tabular-nums">
                {`${fmtInt(row.keyEvents)} leads`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
