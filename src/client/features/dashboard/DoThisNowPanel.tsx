import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { getVisibilityBrief } from "@/serverFunctions/visibility";
import { DashPanel } from "./parts";

const SOURCE_LABEL = {
  google: "Google",
  bing: "Bing",
  ecommerce: "Product feeds",
  pages: "Page score",
} as const;

function WeekList({
  title,
  points,
}: {
  title: string;
  points: Array<{ key: string; title: string; detail: string }>;
}) {
  return (
    <section className="o-dash-props-msg">
      <h3 className="o-di-sub">{title}</h3>
      {points.length === 0 ? (
        <p>None.</p>
      ) : (
        <ul className="grid gap-2">
          {points.map((point) => (
            <li key={point.key}>
              <strong>{point.title}</strong>
              <br />
              <span className="line-clamp-3">{point.detail}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * The shortest answer to "what should we do right now": the few jobs that
 * should add the most clicks, drawn from every connected source. The same list
 * is what an AI agent gets from get_visibility_brief.
 */
export function DoThisNowPanel({ projectId }: { projectId: string }) {
  const query = useQuery({
    queryKey: ["visibilityBrief", projectId],
    queryFn: () => getVisibilityBrief({ data: { projectId } }),
    staleTime: 15 * 60_000,
    retry: false,
  });
  const brief = query.data;
  const unread = brief?.sources.filter((s) => s.state !== "read") ?? [];
  const week = brief?.week;
  return (
    <DashPanel id="do-this-now" wide title="Do this now">
      <div className="o-di-body">
        {week ? (
          <div className="grid gap-3 md:grid-cols-3">
            <WeekList title="Wins" points={week.wins} />
            <WeekList title="Problems" points={week.problems} />
            <WeekList
              title={`Waiting for approval (${week.approvalsWaiting})`}
              points={week.approvals}
            />
          </div>
        ) : null}
        {week && week.approvalsWaiting > 0 ? (
          <p className="o-dash-props-msg">
            <Link
              to="/p/$projectId/action-plan"
              params={{ projectId }}
              className="underline"
            >
              Approve or decline in the action plan
            </Link>
          </p>
        ) : null}
        {query.isPending ? (
          <p className="o-dash-props-msg">Reading every connected source…</p>
        ) : query.isError || !brief ? (
          <p className="o-dash-props-msg">
            Couldn't build the list. Try again.
          </p>
        ) : brief.actions.length === 0 ? (
          <p className="o-dash-props-msg">
            Nothing stands out. Connect Search Console, Bing or a product feed
            to get a list.
          </p>
        ) : (
          <ol
            className="o-dash-props-msg"
            style={{ listStyle: "decimal inside" }}
          >
            {brief.actions.map((action) => (
              <li key={action.key}>
                <strong>{action.title}</strong>
                {action.estClicks
                  ? ` (about +${action.estClicks} clicks a month)`
                  : ""}
                <br />
                <span>
                  {SOURCE_LABEL[action.source]}: {action.evidence}
                </span>
              </li>
            ))}
          </ol>
        )}
        {unread.length > 0 ? (
          <p className="o-dash-props-msg">
            Not read: {unread.map((s) => `${s.name} (${s.note})`).join("; ")}
          </p>
        ) : null}
      </div>
    </DashPanel>
  );
}
