import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import {
  CaretRightIcon,
  CheckCircleIcon,
  InfoIcon,
  TrendDownIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import {
  buildAttention,
  type AttentionArea,
  type AttentionItem,
} from "@/shared/dashboard/attention";
import { scoreOf, type MonthlyRow } from "@/shared/dashboard/monthly";
import { formatCount } from "@/client/features/search-performance/SearchPerformanceColumns";
import { DashPanel } from "./parts";
import { googleHealthQuery, trendsQuery, workQuery } from "./insightsQueries";
import { useMonthly } from "./useMonthly";
import { ChangeChip, Spark, figure } from "./insightsParts";

const ICON = {
  bad: TrendDownIcon,
  warn: WarningIcon,
  good: CheckCircleIcon,
  info: InfoIcon,
} as const;

function AreaLink({
  area,
  projectId,
}: {
  area: AttentionArea;
  projectId: string;
}) {
  const props = {
    params: { projectId },
    className: "o-di-go",
    "aria-label": "Open",
  };
  const chevron = <CaretRightIcon aria-hidden />;
  switch (area) {
    case "search":
      return (
        <Link to="/p/$projectId/search-performance" {...props}>
          {chevron}
        </Link>
      );
    case "pages":
      return (
        <Link to="/p/$projectId/pages" {...props}>
          {chevron}
        </Link>
      );
    case "tasks":
      return (
        <Link to="/p/$projectId/action-plan" {...props}>
          {chevron}
        </Link>
      );
    case "lab":
      return (
        <Link to="/p/$projectId/lab" {...props}>
          {chevron}
        </Link>
      );
    case "local":
      return (
        <Link to="/p/$projectId/local-seo" {...props}>
          {chevron}
        </Link>
      );
    case "setup":
      return (
        <Link to="/p/$projectId/settings" {...props}>
          {chevron}
        </Link>
      );
    case "targets":
      return (
        <a href="#work" className="o-di-go" aria-label="Open">
          {chevron}
        </a>
      );
  }
}

/** The headline numbers: this month on pace, each against last month. */
const HEADLINE: { family: string; label: string }[] = [
  { family: "search-clicks", label: "Search clicks" },
  { family: "search-impressions", label: "Search impressions" },
  { family: "visits", label: "Website visits" },
  { family: "keyevents", label: "Key events" },
  { family: "ai-visits", label: "AI assistant visits" },
  { family: "gbp-calls", label: "Calls from profiles" },
];

function headlineRows(
  rows: MonthlyRow[],
): { label: string; row: MonthlyRow }[] {
  return HEADLINE.flatMap((spec) => {
    const row = rows.find((r) => r.family === spec.family);
    return row ? [{ label: spec.label, row }] : [];
  });
}

export function AttentionPanel({
  projectId,
  missing,
}: {
  projectId: string;
  missing: string[];
}) {
  const monthly = useMonthly(projectId);
  const trends = useQuery(trendsQuery(projectId));
  const work = useQuery(workQuery(projectId));
  const google = useQuery(googleHealthQuery(projectId));
  const rows = monthly.rows;
  const headline = headlineRows(rows);
  const queryTrends =
    trends.data && trends.data.connected ? trends.data.queries : null;
  const items: AttentionItem[] = buildAttention({
    rows,
    queryTrends,
    tasks: work.data?.tasks ?? null,
    experiments: work.data?.experiments ?? null,
    targets: work.data?.targets
      ? {
          behind: work.data.targets
            .filter((t) => t.status === "behind")
            .map((t) => t.label),
          reached: work.data.targets
            .filter((t) => t.status === "reached")
            .map((t) => t.label),
        }
      : null,
    missing,
    reconnect: [
      ...(google.data?.searchConsole === "reconnect" ? ["Search Console"] : []),
      ...(google.data?.analytics === "reconnect" ? ["Google Analytics"] : []),
      ...(google.data?.businessProfile === "reconnect"
        ? ["Google Business Profile"]
        : []),
    ],
  });
  const settled = !monthly.loading && !trends.isPending;

  return (
    <DashPanel
      id="attention"
      wide
      title="At a glance"
      meta="This month on pace, against last month"
    >
      <div className="o-di-body">
        {headline.length > 0 ? (
          <ul className="o-di-tiles">
            {headline.map(({ label, row }) => {
              const score = scoreOf(row);
              return (
                <li key={row.id} className="o-di-tile">
                  <span className="o-di-tile-l">{label}</span>
                  <b>{figure(row, score.latest)}</b>
                  <div className="o-di-tile-f">
                    <ChangeChip row={row} score={score} />
                    <Spark row={row} />
                  </div>
                </li>
              );
            })}
          </ul>
        ) : null}
        <h3 className="o-di-sub">Needs your attention</h3>
        {!settled && items.length === 0 ? (
          <p className="o-dash-props-msg">Reading your numbers…</p>
        ) : items.length === 0 ? (
          <p className="o-dash-props-msg">
            Nothing stands out right now. Searches, experiments and targets are
            all steady.
          </p>
        ) : (
          <ul className="o-di-attn">
            {items.map((item) => {
              const Icon = ICON[item.level];
              return (
                <li
                  key={item.id}
                  className={cn("o-di-item", `o-${item.level}`)}
                >
                  <Icon aria-hidden className="o-di-ic" />
                  <div>
                    <strong>{item.title}</strong>
                    <span>{item.detail}</span>
                  </div>
                  <AreaLink area={item.area} projectId={projectId} />
                </li>
              );
            })}
          </ul>
        )}
        {work.data?.history &&
        (!work.data.history.gsc.oldestDay ||
          !work.data.history.ga4.oldestDay) ? (
          <p className="o-dash-props-msg">
            Saving a daily copy of your Search Console and Analytics numbers in
            the background. Experiments and some trends get sharper as it fills.{" "}
            {formatCount(work.data.history.targetDays)} days is the aim.
          </p>
        ) : null}
      </div>
    </DashPanel>
  );
}
