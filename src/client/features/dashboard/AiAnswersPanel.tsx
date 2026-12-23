import { useQuery } from "@tanstack/react-query";
import { getAiAnswerTargets } from "@/serverFunctions/aiAnswers";
import { DashPanel } from "./parts";

const STATE_LABEL = {
  no_page: "No page answers it",
  not_ranking: "Ranks below page one",
  weak_answer: "Hard to quote",
  winning: "Winning",
} as const;

function trend(now: number, before: number | undefined): string {
  if (before === undefined) return "";
  if (before === 0) return now === 0 ? "" : " (new this month)";
  const pct = Math.round(((now - before) / before) * 100);
  return ` (${pct >= 0 ? "+" : ""}${pct}% on last month)`;
}

/**
 * The questions AI tools get asked that this site could answer, and the
 * shortest list of what to write or fix to be the answer they quote. The same
 * list is what an AI agent gets from get_ai_answer_targets.
 */
export function AiAnswersPanel({ projectId }: { projectId: string }) {
  const query = useQuery({
    queryKey: ["aiAnswerTargets", projectId],
    queryFn: () => getAiAnswerTargets({ data: { projectId } }),
    staleTime: 15 * 60_000,
    retry: false,
  });
  const data = query.data;
  return (
    <DashPanel id="ai-answers" wide title="Win AI answers">
      {query.isPending ? (
        <p className="o-dash-props-msg">Reading what people ask…</p>
      ) : query.isError || !data ? (
        <p className="o-dash-props-msg">Couldn't build the list. Try again.</p>
      ) : (
        <>
          <p className="o-dash-props-msg">
            {data.demand.now.queries} questions and lists searched,{" "}
            {data.demand.now.impressions} impressions
            {trend(
              data.demand.now.impressions,
              data.demand.before?.impressions,
            )}
            .
            {data.aiVisits
              ? ` ${data.aiVisits.total} visits came from AI tools.`
              : ""}
          </p>
          {data.targets.length === 0 ? (
            <p className="o-dash-props-msg">
              No questions to win yet. Connect Search Console or Bing to see
              what people ask.
            </p>
          ) : (
            <ol
              className="o-dash-props-msg"
              style={{ listStyle: "decimal inside" }}
            >
              {data.targets.map((t) => (
                <li key={t.prompt}>
                  <strong>{t.prompt}</strong>
                  <br />
                  <span>
                    {STATE_LABEL[t.state]}. {t.impressions} impressions
                    {t.position === null
                      ? ""
                      : `, position ${Math.round(t.position)}`}
                    .
                  </span>
                  <br />
                  <span>Also get it on: {t.publishOn[0]}</span>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </DashPanel>
  );
}
