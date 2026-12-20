import { useQuery } from "@tanstack/react-query";
import { cn } from "cn";
import { formatCount } from "@/client/features/search-performance/SearchPerformanceColumns";
import { DashPanel, PanelLink } from "./parts";
import { workQuery } from "./insightsQueries";

const TONE: Record<string, string> = {
  good: "o-good",
  bad: "o-bad",
  neutral: "o-neutral",
};

function Tile({
  title,
  children,
  link,
}: {
  title: string;
  children: React.ReactNode;
  link?: React.ReactNode;
}) {
  return (
    <section className="o-di-wtile">
      <h3>{title}</h3>
      {children}
      {link}
    </section>
  );
}

function Fig({ n, label }: { n: number; label: string }) {
  return (
    <div className="o-di-fig">
      <b>{formatCount(n)}</b>
      <span>{label}</span>
    </div>
  );
}

/** What the team is doing about the numbers, and what is waiting on them. */
export function WorkPanel({ projectId }: { projectId: string }) {
  const query = useQuery(workQuery(projectId));
  const data = query.data;
  const history = data?.history;
  return (
    <DashPanel
      id="work-progress"
      wide
      title="Work in progress"
      meta="Tasks, experiments and changes"
    >
      <div className="o-di-body">
        {query.isError ? (
          <p className="o-dash-props-msg">Couldn't read the work summary.</p>
        ) : !data ? (
          <p className="o-dash-props-msg">Loading…</p>
        ) : (
          <div className="o-di-wgrid">
            {data.tasks ? (
              <Tile
                title="Action plan"
                link={
                  <PanelLink
                    to="/p/$projectId/action-plan"
                    params={{ projectId }}
                  >
                    Open plan
                  </PanelLink>
                }
              >
                <div className="o-di-figs">
                  <Fig n={data.tasks.open} label="open" />
                  <Fig n={data.tasks.high} label="high priority" />
                  <Fig n={data.tasks.doneThisMonth} label="done this month" />
                </div>
              </Tile>
            ) : null}
            {data.experiments ? (
              <Tile
                title="Experiments"
                link={
                  <PanelLink to="/p/$projectId/lab" params={{ projectId }}>
                    Open SEO Lab
                  </PanelLink>
                }
              >
                <div className="o-di-figs">
                  <Fig n={data.experiments.running} label="running" />
                  <Fig n={data.experiments.concluded} label="concluded" />
                  <Fig
                    n={data.changes?.last30Days ?? 0}
                    label="changes logged, 30 days"
                  />
                </div>
                {data.experiments.ready.length > 0 ? (
                  <ul className="o-di-ready">
                    {data.experiments.ready.map((e) => (
                      <li key={e.code} className={cn(TONE[e.tone])}>
                        <b>{e.code}</b> {e.headline}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </Tile>
            ) : null}
            {history ? (
              <Tile title="Stored daily history">
                <ul className="o-di-hist">
                  <li>
                    <span>Search Console</span>
                    {history.gsc.oldestDay && history.gsc.newestDay
                      ? `${history.gsc.oldestDay} to ${history.gsc.newestDay}`
                      : "filling"}
                  </li>
                  <li>
                    <span>Analytics</span>
                    {history.ga4.oldestDay && history.ga4.newestDay
                      ? `${history.ga4.oldestDay} to ${history.ga4.newestDay}`
                      : "filling"}
                  </li>
                </ul>
                <p className="o-di-note">
                  Kept by the tool, so experiments and trends don't depend on
                  what Google still serves.
                </p>
              </Tile>
            ) : null}
          </div>
        )}
      </div>
    </DashPanel>
  );
}
