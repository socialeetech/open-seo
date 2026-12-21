import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CheckCircleIcon, CircleIcon } from "@phosphor-icons/react";
import { getProjectSetup } from "@/serverFunctions/projectSetup";
import type { SetupItemId } from "@/server/features/dashboard/services/ProjectSetupService";

type Copy = { title: string; why: string; cta: string };

const COPY: Record<SetupItemId, Copy> = {
  search_console: {
    title: "Connect Search Console",
    why: "Real clicks, impressions and positions. Almost every screen gets better with it.",
    cta: "Connect",
  },
  analytics: {
    title: "Connect Google Analytics",
    why: "Shows which pages bring visitors who do something, and visits from AI tools.",
    cta: "Connect",
  },
  wordpress: {
    title: "Connect your website",
    why: "Reads your pages and logs every edit on its own, so you can see what each change did. Works with WordPress, Shopify and most other sites.",
    cta: "Connect",
  },
  keywords: {
    title: "Track the keywords you want to rank for",
    why: "Rank checks, content gaps and ideas are all built around this list.",
    cta: "Add keywords",
  },
  local: {
    title: "Link Google Business Profiles",
    why: "Local rankings, profile checks and one total across every location.",
    cta: "Link a profile",
  },
  content_ideas: {
    title: "Find content ideas",
    why: "Rising searches and questions around your keywords. Runs only when you press the button.",
    cta: "Find ideas",
  },
};

function Cta({
  id,
  projectId,
  label,
}: {
  id: SetupItemId;
  projectId: string;
  label: string;
}) {
  const className = "o-btn o-btn-primary o-sm";
  const params = { projectId };
  switch (id) {
    case "search_console":
    case "analytics":
      return (
        <Link to="/p/$projectId/settings" params={params} className={className}>
          {label}
        </Link>
      );
    case "wordpress":
      return (
        <Link to="/p/$projectId/lab" params={params} className={className}>
          {label}
        </Link>
      );
    case "keywords":
      return (
        <Link
          to="/p/$projectId/rank-tracking"
          params={params}
          className={className}
        >
          {label}
        </Link>
      );
    case "local":
      return (
        <Link
          to="/p/$projectId/local-seo"
          params={params}
          className={className}
        >
          {label}
        </Link>
      );
    case "content_ideas":
      return (
        <Link
          to="/p/$projectId/content-ideas"
          params={params}
          className={className}
        >
          {label}
        </Link>
      );
  }
}

/**
 * The few connections that make the rest of the app useful, in the order that
 * works. Leads the dashboard until every one is done, then goes away.
 */
export function ProjectSetupChecklist({ projectId }: { projectId: string }) {
  const query = useQuery({
    queryKey: ["projectSetup", projectId],
    queryFn: () => getProjectSetup({ data: { projectId } }),
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
  });
  const items = query.data;
  if (!items) return null;
  const left = items.filter((item) => !item.done);
  if (left.length === 0) return null;
  const next = left[0];
  return (
    <section
      aria-label="Set up this project"
      className="o-panel o-thick o-cast o-dash-setup"
    >
      <header className="o-dash-steps-head">
        <div>
          <h2 className="o-panel-title">Set up this project</h2>
          <p>
            {items.length - left.length} of {items.length} done. Next:{" "}
            {next ? COPY[next.id].title.toLowerCase() : ""}.
          </p>
        </div>
      </header>
      <ul className="o-dash-setup-list">
        {items.map((item) => {
          const copy = COPY[item.id];
          const isNext = next?.id === item.id;
          return (
            <li
              key={item.id}
              className="o-dash-setup-row"
              data-state={item.done ? "done" : isNext ? "next" : "todo"}
            >
              {item.done ? (
                <CheckCircleIcon aria-hidden weight="fill" />
              ) : (
                <CircleIcon aria-hidden />
              )}
              <div className="o-dash-setup-text">
                <b>{copy.title}</b>
                <small>
                  {item.done ? (item.note ?? "Done") : (item.note ?? copy.why)}
                </small>
              </div>
              {item.done ? null : (
                <Cta id={item.id} projectId={projectId} label={copy.cta} />
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
