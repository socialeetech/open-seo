import { Panel, PanelHead } from "@/client/components/optic";
import type { Verdict } from "@/shared/local-intel/diagnose";
import { localImpact, type LocalImpact } from "@/shared/local-intel/impact";
import { totalsOf } from "@/shared/seo-tasks/summary";
import type { LocalIntelState } from "./useLocalIntel";
import { Change, pct, scoreTone, VERDICT_LABEL } from "./parts";

function avg(values: number[]) {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
}

type Props = {
  state: LocalIntelState;
  onOpen: (tab: "visibility" | "competitors" | "why" | "tasks") => void;
};

/** The five questions, answered in one place, each linking to its detail. */
export function OverviewTab({ state, onOpen }: Props) {
  const { analysis, tasks } = state;
  if (!analysis || analysis.diagnoses.length === 0)
    return (
      <Panel>
        <p className="text-[13px]">
          No finished map scan yet. Run a check from the Local SEO page. It
          costs credits, so it's never started from here. Once it's done, this
          page answers: are we visible, how do we compare, why, what to change,
          and is it working.
        </p>
      </Panel>
    );
  const { diagnoses, league, trend } = analysis;
  const score = Math.round(avg(diagnoses.map((d) => d.metrics.score)));
  const top3 = avg(diagnoses.map((d) => d.metrics.top3Share));
  const seen = avg(diagnoses.map((d) => d.metrics.coverage));
  const last = trend.at(-1);
  const before = trend.at(-2);
  const move = last && before ? last.score - before.score : null;
  const rank = 1 + league.rivals.filter((r) => r.top3 > league.own.top3).length;
  const worst = league.rivals[0];
  const counts = new Map<Verdict, number>();
  for (const d of diagnoses)
    counts.set(d.verdict, (counts.get(d.verdict) ?? 0) + 1);
  const open = tasks
    .filter((t) => t.status === "open" || t.status === "doing")
    .slice(0, 5);
  const totals = totalsOf(tasks);
  const now = new Date();
  const impacts: LocalImpact[] = tasks.flatMap((t) =>
    t.status === "done" && t.baseline?.local && t.doneAt
      ? [
          localImpact({
            baseline: t.baseline.local,
            doneAt: t.doneAt,
            diagnoses: analysis.diagnoses,
            trend: analysis.trend,
            now,
          }),
        ]
      : [],
  );
  const judged = impacts.flatMap((i) => (i.ready ? [i] : []));
  return (
    <div className="grid gap-4">
      <Panel>
        <PanelHead title="1. Is the business visible when someone searches locally?" />
        <p className="text-[13px]">
          Visibility score{" "}
          <span className={`font-semibold ${scoreTone(score)}`}>{score}</span>{" "}
          out of 100. Seen on {pct(seen)} of the map and in the top 3 on{" "}
          {pct(top3)}.
          {move === null ? " One check so far, so no trend yet." : null}{" "}
          <Change value={move} />
        </p>
        <button
          type="button"
          className="o-btn o-sm o-btn-secondary mt-2"
          onClick={() => onOpen("visibility")}
        >
          See the map
        </button>
      </Panel>

      <Panel>
        <PanelHead title="2. How does it compare with nearby competitors?" />
        <p className="text-[13px]">
          {league.rivals.length === 0
            ? "No other businesses appear in the scans yet."
            : `Ranks ${rank} of ${league.rivals.length + 1} for top-3 spots across the same keywords and places.${worst ? ` ${worst.title} is the one costing the most: it's in the top 3 on ${worst.versus?.takeovers ?? 0} spots where you aren't.` : ""}`}
        </p>
        <button
          type="button"
          className="o-btn o-sm o-btn-secondary mt-2"
          onClick={() => onOpen("competitors")}
        >
          See competitors
        </button>
      </Panel>

      <Panel>
        <PanelHead title="3. Why is it that way?" />
        <p className="text-[13px]">
          {[...counts]
            .map(
              ([v, n]) =>
                `${n} ${n === 1 ? "keyword" : "keywords"}: ${VERDICT_LABEL[v]}`,
            )
            .join(" · ")}
        </p>
        <button
          type="button"
          className="o-btn o-sm o-btn-secondary mt-2"
          onClick={() => onOpen("why")}
        >
          See the reasons
        </button>
      </Panel>

      <Panel>
        <PanelHead title="4. What should we change?" />
        {open.length === 0 ? (
          <p className="text-[13px]">
            Nothing open. Run a check after your next change.
          </p>
        ) : (
          <ul className="list-disc space-y-0.5 pl-5 text-[13px]">
            {open.map((t) => (
              <li key={t.id}>{t.title}</li>
            ))}
          </ul>
        )}
        <button
          type="button"
          className="o-btn o-sm o-btn-secondary mt-2"
          onClick={() => onOpen("tasks")}
        >
          All {totals.open + totals.doing} tasks
        </button>
      </Panel>

      <Panel>
        <PanelHead title="5. Is it working?" />
        <p className="text-[13px]">
          {totals.done === 0
            ? "Nothing marked done yet. Mark tasks done as the work gets finished, and the map score is remembered that day."
            : judged.length === 0
              ? `${totals.done} done. Impact shows two weeks after a task is done, once a newer check exists.`
              : `${judged.filter((j) => j.verdict === "up").length} up, ${judged.filter((j) => j.verdict === "flat").length} flat, ${judged.filter((j) => j.verdict === "down").length} down, out of ${judged.length} judged so far (${totals.done} done).`}
        </p>
      </Panel>
    </div>
  );
}
