import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Panel, PanelHead, Spinner } from "@/client/components/optic";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { scorePagesNow } from "@/serverFunctions/pageScore";
import { PageScoreSchedule } from "./PageScoreSchedule";
import { pageScoreScheduleKey, pageScoresQuery } from "./pageScoreQueries";

/** The site's average page score, how it moved, and how often pages are
 *  re-scored. Sits at the top of the Pages screen. */
export function PageScoreSummary({ projectId }: { projectId: string }) {
  const client = useQueryClient();
  const query = useQuery(pageScoresQuery(projectId));
  const score = useMutation({
    mutationFn: () => scorePagesNow({ data: { projectId } }),
    onSuccess: async (result) => {
      await client.invalidateQueries({ queryKey: ["pageScores", projectId] });
      void client.invalidateQueries({
        queryKey: pageScoreScheduleKey(projectId),
      });
      toast.success(
        `Scored ${result.scored} pages. PageSpeed keeps testing the rest in the background and the scores update when it is done.`,
      );
    },
    onError: (error) => toast.error(getStandardErrorMessage(error)),
  });
  const summary = query.data?.summary;
  const trend = query.data?.trend ?? [];
  return (
    <Panel labelledBy="page-score-summary">
      <PanelHead
        id="page-score-summary"
        title="Page scores"
        actions={
          <button
            type="button"
            className="o-btn o-btn-secondary o-sm"
            disabled={score.isPending}
            onClick={() => score.mutate()}
          >
            {score.isPending ? <Spinner size="xs" /> : null} Score all pages
          </button>
        }
      />
      {summary && summary.scored > 0 ? (
        <dl className="o-dash-stats">
          <div>
            <dt>Average score</dt>
            <dd>{summary.average ?? "-"}</dd>
          </div>
          <div>
            <dt>Pages scored</dt>
            <dd>{summary.scored}</dd>
          </div>
          <div>
            <dt>Below 60</dt>
            <dd>{summary.weak}</dd>
          </div>
          <div>
            <dt>Vs about a month ago</dt>
            <dd>
              {summary.change === null
                ? "-"
                : `${summary.change > 0 ? "+" : ""}${summary.change} pts`}
            </dd>
          </div>
        </dl>
      ) : (
        <p className="o-hint">
          {query.isPending
            ? "Loading the scores..."
            : "No pages scored yet. Press Score all pages, or wait for the next scheduled round."}
        </p>
      )}
      {trend.length > 1 ? (
        <p className="o-hint">
          Average by round:{" "}
          {trend
            .slice(-6)
            .map((point) => `${point.day.slice(5)}: ${point.average}`)
            .join(", ")}
          .
        </p>
      ) : null}
      <PageScoreSchedule projectId={projectId} />
    </Panel>
  );
}
