import { useState } from "react";
import { GROUP_LABEL, GROUP_ORDER } from "@/shared/seo-plan/plan";
import { pathOf } from "@/shared/seo-plan/ctr";
import type {
  Conflict,
  Decay,
  DecayCause,
  Opportunity,
  OpportunityKind,
  PlanTask,
} from "@/shared/seo-plan/types";

export function Score({ value, title }: { value: number; title?: string }) {
  const tone =
    value >= 65
      ? "text-[#dc2626]"
      : value >= 45
        ? "text-[#b45309]"
        : "text-[var(--o-ink-2)]";
  const word = value >= 65 ? "High" : value >= 45 ? "Medium" : "Low";
  return (
    <span className={`font-medium tabular-nums ${tone}`} title={title}>
      {word} {value}
    </span>
  );
}

function PageLink({ page }: { page: string }) {
  return (
    <a className="underline" href={page} target="_blank" rel="noreferrer">
      {pathOf(page)}
    </a>
  );
}

export function PlanTab({ tasks }: { tasks: PlanTask[] }) {
  if (tasks.length === 0)
    return (
      <p className="o-hint">
        Nothing to plan yet. The plan fills in once Search Console shows enough
        searches for this site.
      </p>
    );
  return (
    <div className="grid gap-5">
      {GROUP_ORDER.map((group) => {
        const list = tasks.filter((t) => t.group === group);
        if (list.length === 0) return null;
        return (
          <section key={group} aria-label={GROUP_LABEL[group]}>
            <h3 className="mb-1 text-[14px] font-semibold">
              {GROUP_LABEL[group]}{" "}
              <span className="font-normal text-[var(--o-ink-3)]">
                {list.length} {list.length === 1 ? "task" : "tasks"}
              </span>
            </h3>
            <ul className="divide-y divide-[var(--o-line)] text-[13px]">
              {list.map((t) => (
                <li key={t.id} className="flex gap-3 py-2">
                  <div className="w-24 shrink-0">
                    <Score value={t.priority} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{t.title}</div>
                    <div className="text-[var(--o-ink-2)]">{t.detail}</div>
                  </div>
                  <div className="w-24 shrink-0 text-right text-[12px] text-[var(--o-ink-2)]">
                    {t.estClicks
                      ? `~${t.estClicks.toLocaleString()} clicks`
                      : ""}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

const KIND_LABEL: Record<OpportunityKind, string> = {
  push: "Move up",
  ctr: "Fix snippet",
  create: "Create page",
};
const KINDS: Array<{ id: OpportunityKind | "all"; label: string }> = [
  { id: "all", label: "All" },
  { id: "push", label: "Move up" },
  { id: "ctr", label: "Fix snippet" },
  { id: "create", label: "Create page" },
];

export function OpportunitiesTab({ rows }: { rows: Opportunity[] }) {
  const [kind, setKind] = useState<OpportunityKind | "all">("all");
  const shown = kind === "all" ? rows : rows.filter((r) => r.kind === kind);
  if (rows.length === 0)
    return (
      <p className="o-hint">
        No opportunities found yet. They appear when Search Console has searches
        at spots 6 to 30, pages with weak click rates, or researched keywords
        the site doesn't show up for.
      </p>
    );
  return (
    <div className="grid gap-2">
      <div role="group" aria-label="Show" className="flex flex-wrap gap-1.5">
        {KINDS.map((k) => (
          <button
            key={k.id}
            type="button"
            className={`o-btn o-sm ${kind === k.id ? "o-btn-primary" : "o-btn-secondary"}`}
            aria-pressed={kind === k.id}
            onClick={() => setKind(k.id)}
          >
            {k.label}
          </button>
        ))}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] text-[13px]">
          <thead className="text-left text-[12px] text-[var(--o-ink-2)]">
            <tr>
              <th className="py-2 pr-3 font-medium">Search</th>
              <th className="py-2 pr-3 font-medium">Type</th>
              <th className="py-2 pr-3 text-right font-medium">Spot</th>
              <th className="py-2 pr-3 text-right font-medium">Views</th>
              <th className="py-2 pr-3 text-right font-medium">Searches/mo</th>
              <th className="py-2 pr-3 font-medium">Priority</th>
              <th className="py-2 font-medium">What to do</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id} className="align-top">
                <td className="py-1.5 pr-3 font-medium">
                  {r.query}
                  {r.page ? (
                    <div className="text-[12px] font-normal text-[var(--o-ink-2)]">
                      <PageLink page={r.page} />
                    </div>
                  ) : null}
                </td>
                <td className="py-1.5 pr-3">{KIND_LABEL[r.kind]}</td>
                <td className="py-1.5 pr-3 text-right tabular-nums">
                  {r.position === null ? "-" : r.position.toFixed(1)}
                </td>
                <td className="py-1.5 pr-3 text-right tabular-nums">
                  {r.impressions.toLocaleString()}
                </td>
                <td className="py-1.5 pr-3 text-right tabular-nums">
                  {r.volume?.toLocaleString() ?? "-"}
                </td>
                <td className="py-1.5 pr-3">
                  <Score
                    value={r.priority}
                    title={`Fit ${r.parts.fit} · Room ${r.parts.room} · Traffic ${r.parts.traffic} · Ease ${r.parts.feasibility} · Trend ${r.parts.trend}`}
                  />
                </td>
                <td className="py-1.5 text-[var(--o-ink-2)]">
                  {r.why} {r.action}
                  {r.estClicks > 0 ? (
                    <span className="ml-1 text-[var(--o-ink-3)]">
                      (about {r.estClicks.toLocaleString()} more clicks a month)
                    </span>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ConflictsTab({ rows }: { rows: Conflict[] }) {
  if (rows.length === 0)
    return (
      <p className="o-hint">
        No pages are splitting the same searches. A page pair shows up here when
        both earn a real share of the views for the same search.
      </p>
    );
  return (
    <ul className="grid gap-3">
      {rows.map((c) => (
        <li
          key={c.id}
          className="rounded border border-[var(--o-line)] p-3 text-[13px]"
        >
          <div className="mb-1 flex items-center gap-2">
            <Score value={c.priority} />
            <span className="text-[var(--o-ink-2)]">
              {c.queryCount} {c.queryCount === 1 ? "search" : "searches"},{" "}
              {c.impressions.toLocaleString()} views
            </span>
          </div>
          <table className="mb-2 w-full text-[13px]">
            <tbody>
              {c.pages.map((p) => (
                <tr key={p.page}>
                  <td className="py-0.5 pr-3">
                    <PageLink page={p.page} />
                  </td>
                  <td className="py-0.5 pr-3 text-right tabular-nums">
                    {p.clicks} clicks
                  </td>
                  <td className="py-0.5 pr-3 text-right tabular-nums">
                    {p.impressions.toLocaleString()} views
                  </td>
                  <td className="py-0.5 text-right tabular-nums">
                    spot {p.position.toFixed(1)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mb-1 text-[var(--o-ink-2)]">
            Searches: {c.queries.map((q) => q.query).join(", ")}
          </div>
          <div>{c.advice}</div>
        </li>
      ))}
    </ul>
  );
}

const CAUSE_LABEL: Record<DecayCause, string> = {
  rank: "Lost ground",
  demand: "Fewer searches",
  ctr: "Fewer clicks",
  mixed: "Both",
};

export function DecayTab({ rows }: { rows: Decay[] }) {
  if (rows.length === 0)
    return (
      <p className="o-hint">
        No page lost a clear share of its clicks against the 28 days before.
      </p>
    );
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-[13px]">
        <thead className="text-left text-[12px] text-[var(--o-ink-2)]">
          <tr>
            <th className="py-2 pr-3 font-medium">Page</th>
            <th className="py-2 pr-3 text-right font-medium">Clicks</th>
            <th className="py-2 pr-3 text-right font-medium">Views</th>
            <th className="py-2 pr-3 text-right font-medium">Spot</th>
            <th className="py-2 pr-3 font-medium">Why</th>
            <th className="py-2 font-medium">What to do</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((d) => (
            <tr key={d.page} className="align-top">
              <td className="py-1.5 pr-3">
                <PageLink page={d.page} />
                <div className="text-[12px] text-[var(--o-ink-2)]">
                  <Score value={d.priority} />
                </div>
              </td>
              <td className="py-1.5 pr-3 text-right tabular-nums">
                {d.clicksNow} from {d.clicksBefore}
                <div className="text-[12px] text-[#dc2626]">{d.changePct}%</div>
              </td>
              <td className="py-1.5 pr-3 text-right tabular-nums">
                {d.impressionsNow.toLocaleString()} from{" "}
                {d.impressionsBefore.toLocaleString()}
              </td>
              <td className="py-1.5 pr-3 text-right tabular-nums">
                {d.positionNow.toFixed(1)} from {d.positionBefore.toFixed(1)}
              </td>
              <td className="py-1.5 pr-3">{CAUSE_LABEL[d.cause]}</td>
              <td className="py-1.5 text-[var(--o-ink-2)]">
                {d.advice}
                {d.lostQueries.length > 0 ? (
                  <div className="mt-0.5 text-[12px]">
                    Lost most on: {d.lostQueries.map((q) => q.query).join(", ")}
                  </div>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
