import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LightbulbIcon, WarningIcon } from "@phosphor-icons/react";
import {
  ExportMenu,
  PageFrame,
  PageHead,
  Panel,
  SectionMessage,
} from "@/client/components/optic";
import { exportRows } from "@/client/lib/exportRows";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import type { IdeaKind } from "@/shared/content-ideas/ideas";
import { contentIdeasQuery } from "./seoLabQueries";
import { refreshContentIdeas } from "@/serverFunctions/contentIdeas";

const FILTERS: Array<{ id: IdeaKind | "all"; label: string }> = [
  { id: "all", label: "All" },
  { id: "rising", label: "Rising" },
  { id: "question", label: "Questions" },
  { id: "related", label: "Related" },
  { id: "top", label: "Steady" },
];
const KIND_LABEL: Record<IdeaKind, string> = {
  rising: "Rising",
  question: "Question",
  related: "Related",
  top: "Steady",
};

/** What people are starting to search for, and ask, around the keywords you track. */
export function ContentIdeasPage({ projectId }: { projectId: string }) {
  const client = useQueryClient();
  const query = useQuery(contentIdeasQuery(projectId));
  const [filter, setFilter] = useState<IdeaKind | "all">("all");
  const refresh = useMutation({
    mutationFn: () => refreshContentIdeas({ data: { projectId } }),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: ["seoLab", "contentIdeas"] }),
  });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);
  const lockedUntil =
    refresh.data?.lockedUntil ?? query.data?.lockedUntil ?? null;
  const minutesLeft =
    lockedUntil && new Date(lockedUntil).getTime() > now
      ? Math.ceil((new Date(lockedUntil).getTime() - now) / 60_000)
      : 0;
  const ideas = query.data?.ideas;
  const shown = useMemo(
    () =>
      ideas ? ideas.filter((i) => filter === "all" || i.kind === filter) : [],
    [ideas, filter],
  );
  const exportAll = (format: "csv" | "excel" | "sheets") =>
    exportRows({
      format,
      feature: "content-ideas",
      filename: "content-ideas",
      headers: ["Idea", "Type", "From keyword", "What to do"],
      rows: (ideas ?? []).map((i) => [
        i.idea,
        KIND_LABEL[i.kind],
        i.seed,
        i.suggestion,
      ]),
    });

  return (
    <PageFrame
      head={
        <PageHead
          title="Content ideas"
          description="Rising searches and People Also Ask questions around the keywords you track. Pick what the site has no page for."
        />
      }
    >
      <div className="grid gap-4">
        {query.isPending ? <p className="o-hint">Loading ideas...</p> : null}
        {query.isError ? (
          <Panel>
            <SectionMessage
              icon={WarningIcon}
              tone="warn"
              title="Couldn't load ideas"
            >
              {getStandardErrorMessage(query.error)}
            </SectionMessage>
          </Panel>
        ) : null}
        {query.data ? (
          <Panel labelledBy="ideas-list">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="o-btn o-sm o-btn-primary"
                disabled={
                  refresh.isPending ||
                  query.data.seedCount === 0 ||
                  minutesLeft > 0
                }
                onClick={() => refresh.mutate()}
              >
                {refresh.isPending
                  ? "Asking..."
                  : minutesLeft > 0
                    ? `Available in ${minutesLeft} min`
                    : "Find new ideas"}
              </button>
              <span className="o-hint">
                {query.data.seedCount} tracked keywords
                {query.data.pending > 0
                  ? `, ${query.data.pending} checks still running (they finish within minutes)`
                  : ""}
                {query.data.lastCollectedAt
                  ? `, last result ${query.data.lastCollectedAt.slice(0, 10)}`
                  : ""}
              </span>
              <div className="ml-auto">
                <ExportMenu label="Export" onExport={exportAll} />
              </div>
            </div>
            {refresh.isError ? (
              <p className="o-hint" role="alert">
                {getStandardErrorMessage(refresh.error)}
              </p>
            ) : null}
            {refresh.data &&
            refresh.data.trendsRequested + refresh.data.paaRequested > 0 ? (
              <p className="o-hint">
                Asked about {refresh.data.trendsRequested} keywords for rising
                searches and {refresh.data.paaRequested} for questions. This
                week: {refresh.data.requestedThisWeek.trends} of{" "}
                {refresh.data.caps.trends} and{" "}
                {refresh.data.requestedThisWeek.paa} of {refresh.data.caps.paa}.
              </p>
            ) : null}
            {query.data.seedCount === 0 ? (
              <SectionMessage
                icon={LightbulbIcon}
                size="page"
                title="No keywords yet"
              >
                Track or save a few keywords first. Ideas are built around them.
              </SectionMessage>
            ) : (
              <>
                <div
                  role="group"
                  aria-label="Show"
                  className="mb-2 flex flex-wrap gap-1.5"
                >
                  {FILTERS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      className={`o-btn o-sm ${filter === f.id ? "o-btn-primary" : "o-btn-secondary"}`}
                      aria-pressed={filter === f.id}
                      onClick={() => setFilter(f.id)}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                {shown.length === 0 ? (
                  <p className="o-hint">
                    Nothing here yet. Press Find new ideas and check back in a
                    few minutes.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table
                      className="w-full min-w-[640px] text-[13px]"
                      id="ideas-list"
                    >
                      <thead className="text-left text-[12px] text-[var(--o-ink-2)]">
                        <tr>
                          <th className="py-2 pr-3 font-medium">Idea</th>
                          <th className="py-2 pr-3 font-medium">Type</th>
                          <th className="py-2 pr-3 font-medium">
                            From keyword
                          </th>
                          <th className="py-2 font-medium">What to do</th>
                        </tr>
                      </thead>
                      <tbody>
                        {shown.map((i) => (
                          <tr key={`${i.kind}-${i.idea}`} className="align-top">
                            <td className="py-1.5 pr-3 font-medium">
                              {i.idea}
                            </td>
                            <td className="py-1.5 pr-3">
                              {KIND_LABEL[i.kind]}
                            </td>
                            <td className="py-1.5 pr-3 text-[var(--o-ink-2)]">
                              {i.seed}
                            </td>
                            <td className="py-1.5 text-[var(--o-ink-2)]">
                              {i.suggestion}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </Panel>
        ) : null}
      </div>
    </PageFrame>
  );
}
