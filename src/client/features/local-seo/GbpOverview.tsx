import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { getGbpOverview } from "@/serverFunctions/gbp";
import type { GbpInsights, GbpMetric } from "@/shared/gbp/types";
import { GBP_DESCRIPTION_MAX_CHARS } from "@/shared/gbp";
import { FindingList } from "./LocalAuditPanel";
import { GbpPosts } from "./GbpPosts";

type Overview = Awaited<ReturnType<typeof getGbpOverview>>;
type Tab = "insights" | "profile" | "posts";

const TABS: Array<{ id: Tab; label: string }> = [
  { id: "insights", label: "Performance" },
  { id: "profile", label: "Profile review" },
  { id: "posts", label: "Posts" },
];
const VIEW_METRICS: GbpMetric[] = [
  "BUSINESS_IMPRESSIONS_DESKTOP_MAPS",
  "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH",
  "BUSINESS_IMPRESSIONS_MOBILE_MAPS",
  "BUSINESS_IMPRESSIONS_MOBILE_SEARCH",
];
const WINDOW = 28;

export function GbpOverview({
  projectId,
  trackerId,
}: {
  projectId: string;
  trackerId: string;
}) {
  const [tab, setTab] = useState<Tab>("insights");
  const query = useQuery({
    queryKey: ["localSeo", projectId, "gbp", trackerId, "overview"],
    queryFn: () => getGbpOverview({ data: { projectId, trackerId } }),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
  if (query.isPending)
    return <p className="o-hint">Reading the profile from Google...</p>;
  if (query.isError)
    return <p className="o-hint">{getStandardErrorMessage(query.error)}</p>;
  const data = query.data;
  return (
    <div className="grid gap-3">
      <div role="tablist" className="flex gap-1.5">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`o-btn o-sm ${tab === t.id ? "o-btn-primary" : "o-btn-secondary"}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
            {t.id === "profile" && data.findings.length
              ? ` (${data.findings.length})`
              : ""}
          </button>
        ))}
      </div>
      {data.warnings.map((w) => (
        <p key={w} className="o-hint">
          {w}
        </p>
      ))}
      {tab === "insights" ? <Insights data={data} /> : null}
      {tab === "profile" ? <Profile data={data} /> : null}
      {tab === "posts" ? (
        <GbpPosts projectId={projectId} trackerId={trackerId} data={data} />
      ) : null}
    </div>
  );
}

function windowSum(
  insights: GbpInsights,
  metrics: GbpMetric[],
  prior: boolean,
) {
  let total = 0;
  for (const m of metrics) {
    const days = insights.daily[m];
    const end = prior ? Math.max(0, days.length - WINDOW) : days.length;
    const start = Math.max(0, end - WINDOW);
    total += days.slice(start, end).reduce((s, d) => s + d.value, 0);
  }
  return total;
}

function Tile({
  label,
  now,
  before,
}: {
  label: string;
  now: number;
  before: number;
}) {
  const change =
    before > 0 ? Math.round(((now - before) / before) * 100) : null;
  return (
    <div>
      <div className="text-[12px] text-[var(--o-ink-2)]">{label}</div>
      <div className="text-[22px] font-semibold tabular-nums">
        {now.toLocaleString()}
      </div>
      <div className="text-[12px] text-[var(--o-ink-3)]">
        {change === null
          ? "no earlier data"
          : `${change >= 0 ? "+" : ""}${change}% on the 28 days before`}
      </div>
    </div>
  );
}

function Insights({ data }: { data: Overview }) {
  const insights = data.insights;
  if (!insights)
    return <p className="o-hint">Performance numbers couldn't be read.</p>;
  const rows: Array<[string, GbpMetric[]]> = [
    ["Views on Search and Maps", VIEW_METRICS],
    ["Website clicks", ["WEBSITE_CLICKS"]],
    ["Calls", ["CALL_CLICKS"]],
    ["Direction requests", ["BUSINESS_DIRECTION_REQUESTS"]],
    ["Messages", ["BUSINESS_CONVERSATIONS"]],
  ];
  const days = insights.daily.BUSINESS_IMPRESSIONS_MOBILE_SEARCH.map(
    (d, i) => ({
      date: d.date,
      value: VIEW_METRICS.reduce(
        (s, m) => s + (insights.daily[m][i]?.value ?? 0),
        0,
      ),
    }),
  );
  const max = Math.max(1, ...days.map((d) => d.value));
  return (
    <div className="grid gap-3">
      <p className="text-[12px] text-[var(--o-ink-3)]">
        Last 28 days, {insights.start} to {insights.end}.
      </p>
      <div className="grid gap-3 sm:grid-cols-5">
        {rows.map(([label, metrics]) => (
          <Tile
            key={label}
            label={label}
            now={windowSum(insights, metrics, false)}
            before={windowSum(insights, metrics, true)}
          />
        ))}
      </div>
      <div
        className="flex h-16 items-end gap-px"
        role="img"
        aria-label="Daily views"
      >
        {days.map((d) => (
          <div
            key={d.date}
            className="flex-1 bg-[var(--o-ink-3)]"
            style={{ height: `${Math.max(2, (d.value / max) * 100)}%` }}
            title={`${d.date}: ${d.value}`}
          />
        ))}
      </div>
      <div>
        <div className="mb-1 text-[13px] font-medium">
          What people searched to find the profile (last full month)
        </div>
        {data.searchKeywords.length === 0 ? (
          <p className="o-hint">No search terms were reported.</p>
        ) : (
          <table className="w-full text-[13px]">
            <tbody>
              {data.searchKeywords.slice(0, 15).map((k) => (
                <tr key={k.keyword}>
                  <td className="py-1 pr-3">{k.keyword}</td>
                  <td className="py-1 text-right tabular-nums">
                    {k.impressions !== null
                      ? k.impressions.toLocaleString()
                      : `under ${k.lessThan}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="o-hint">
          Google hides exact numbers for rare terms and shows "under" instead.
        </p>
      </div>
    </div>
  );
}

function Profile({ data }: { data: Overview }) {
  const loc = data.location;
  const facts: Array<[string, string]> = [
    ["Primary category", loc.primaryCategory?.name ?? "none"],
    [
      "Other categories",
      loc.additionalCategories.map((c) => c.name).join(", ") || "none",
    ],
    ["Website", loc.website ?? "none"],
    ["Phone", loc.phone ?? "none"],
    ["Opening hours", loc.hasHours ? "set" : "not set"],
  ];
  return (
    <div className="grid gap-3 text-[13px]">
      <dl className="divide-y divide-[var(--o-line)]">
        {facts.map(([k, v]) => (
          <div key={k} className="flex gap-3 py-1.5">
            <dt className="w-40 shrink-0 text-[var(--o-ink-2)]">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
        <div className="py-1.5">
          <dt className="text-[var(--o-ink-2)]">
            Description ({(loc.description ?? "").length}/
            {GBP_DESCRIPTION_MAX_CHARS})
          </dt>
          <dd className="mt-1 whitespace-pre-wrap">
            {loc.description ?? "none"}
          </dd>
        </div>
      </dl>
      {data.findings.length === 0 ? (
        <p className="o-hint">Nothing to change stands out in the profile.</p>
      ) : (
        <FindingList findings={data.findings} />
      )}
      <p className="o-hint">
        These are suggestions. Nothing is changed on Google. Edit the profile in
        Google, then check here again.
      </p>
    </div>
  );
}
