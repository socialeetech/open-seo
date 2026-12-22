import { useQuery } from "@tanstack/react-query";
import { getVisibilityBrief } from "@/serverFunctions/visibility";
import { DashPanel } from "./parts";

const SOURCE_LABEL = {
  google: "Google",
  bing: "Bing",
  ecommerce: "Product feeds",
  pages: "Page score",
} as const;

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
  return (
    <DashPanel id="do-this-now" wide title="Do this now">
      {query.isPending ? (
        <p className="o-dash-props-msg">Reading every connected source…</p>
      ) : query.isError || !brief ? (
        <p className="o-dash-props-msg">Couldn't build the list. Try again.</p>
      ) : brief.actions.length === 0 ? (
        <p className="o-dash-props-msg">
          Nothing stands out. Connect Search Console, Bing or a product feed to
          get a list.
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
    </DashPanel>
  );
}
