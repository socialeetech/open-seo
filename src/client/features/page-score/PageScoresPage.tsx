import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChartBarIcon } from "@phosphor-icons/react";
import {
  PageFrame,
  PageHead,
  Panel,
  PanelHead,
  SectionMessage,
  Spinner,
} from "@/client/components/optic";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { scorePagesNow } from "@/serverFunctions/pageScore";
import { PageRow } from "./PageScoreRow";
import { PageScoreSchedule } from "./PageScoreSchedule";
import {
  pageScoreScheduleKey,
  pageScoresQuery,
} from "./pageScoreQueries";

const SHOWN = 100;

/** A 0-100 score for every page, saved each round so you can see which pages
 *  are moving. Built from stored numbers only: no credits, no outside calls. */
export function PageScoresPage({ projectId }: { projectId: string }) {
  const client = useQueryClient();
  const query = useQuery(pageScoresQuery(projectId));
  const [open, setOpen] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [showAll, setShowAll] = useState(false);
  const score = useMutation({
    mutationFn: () => scorePagesNow({ data: { projectId } }),
    onSuccess: async (result) => {
      await client.invalidateQueries({ queryKey: ["pageScores", projectId] });
      void client.invalidateQueries({
        queryKey: pageScoreScheduleKey(projectId),
      });
      toast.success(`Scored ${result.scored} pages`);
    },
    onError: (error) => toast.error(getStandardErrorMessage(error)),
  });

  const data = query.data;
  const rows = useMemo(() => {
    const needle = text.trim().toLowerCase();
    return (data?.pages ?? []).filter(
      (p) =>
        needle === "" ||
        p.title.toLowerCase().includes(needle) ||
        p.url.toLowerCase().includes(needle),
    );
  }, [data?.pages, text]);
  const shown = showAll ? rows : rows.slice(0, SHOWN);

  return (
    <PageFrame
      head={
        <PageHead
          title="Page scores"
          description="How well each page is set up to be found, clicked and trusted, and how that moves month on month."
          actions={
            <button
              type="button"
              className="o-btn o-btn-primary"
              disabled={score.isPending}
              onClick={() => score.mutate()}
            >
              {score.isPending ? <Spinner size="xs" /> : null} Score all pages
            </button>
          }
        />
      }
    >
      <div className="grid gap-4">
        <Panel>
          <PageScoreSchedule projectId={projectId} />
        </Panel>
        {query.isError ? (
          <Panel>
            <SectionMessage tone="warn" title="Couldn't load the scores">
              {getStandardErrorMessage(query.error)}
            </SectionMessage>
          </Panel>
        ) : null}
        {query.isPending ? (
          <p className="o-hint">Loading the scores...</p>
        ) : null}
        {data && data.pages.length === 0 ? (
          <Panel>
            <SectionMessage
              icon={ChartBarIcon}
              size="page"
              title="No pages scored yet"
            >
              Press Score all pages. It reads the WordPress snapshot and the
              Search Console, Analytics and PageSpeed numbers already saved
              here, so connect those under Settings first for the full score.
            </SectionMessage>
          </Panel>
        ) : null}
        {data && data.pages.length > 0 ? (
          <>
            <Panel labelledBy="ps-summary">
              <PanelHead id="ps-summary" title="Across the site" />
              <dl className="o-dash-stats">
                <div>
                  <dt>Average score</dt>
                  <dd>{data.summary.average ?? "-"}</dd>
                </div>
                <div>
                  <dt>Pages scored</dt>
                  <dd>{data.summary.scored}</dd>
                </div>
                <div>
                  <dt>Below 60</dt>
                  <dd>{data.summary.weak}</dd>
                </div>
                <div>
                  <dt>Vs about a month ago</dt>
                  <dd>
                    {data.summary.change === null
                      ? "-"
                      : `${data.summary.change > 0 ? "+" : ""}${data.summary.change} pts`}
                  </dd>
                </div>
              </dl>
              {data.trend.length > 1 ? (
                <table className="w-full text-[13px]">
                  <thead className="text-left text-[12px] text-[var(--o-ink-2)]">
                    <tr>
                      <th className="py-2 pr-3 font-medium">Scored on</th>
                      <th className="py-2 pr-3 font-medium">Average</th>
                      <th className="py-2 font-medium">Pages</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.trend.slice(-12).map((point) => (
                      <tr key={point.day}>
                        <td className="py-1 pr-3">{point.day}</td>
                        <td className="py-1 pr-3 tabular-nums">
                          {point.average}
                        </td>
                        <td className="py-1 tabular-nums">{point.pages}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="o-hint">
                  The month on month trend appears after a second round.
                </p>
              )}
            </Panel>

            <Panel labelledBy="ps-pages">
              <PanelHead id="ps-pages" title="Pages, weakest first" />
              <input
                className="o-input"
                type="search"
                placeholder="Filter by title or address"
                aria-label="Filter pages"
                value={text}
                onChange={(event) => setText(event.currentTarget.value)}
              />
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-[13px]">
                  <thead className="text-left text-[12px] text-[var(--o-ink-2)]">
                    <tr>
                      <th className="py-2 pr-3 font-medium">Page</th>
                      <th className="py-2 pr-3 font-medium">Score</th>
                      <th className="py-2 pr-3 font-medium">Month on month</th>
                      <th className="py-2 font-medium">Costs it the most</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((p) => (
                      <PageRow
                        key={p.page}
                        projectId={projectId}
                        row={p}
                        open={open === p.page}
                        onToggle={() =>
                          setOpen(open === p.page ? null : p.page)
                        }
                      />
                    ))}
                  </tbody>
                </table>
              </div>
              {!showAll && rows.length > SHOWN ? (
                <button
                  type="button"
                  className="o-btn o-btn-secondary o-sm"
                  onClick={() => setShowAll(true)}
                >
                  Show all {rows.length} pages
                </button>
              ) : null}
            </Panel>
          </>
        ) : null}
      </div>
    </PageFrame>
  );
}
