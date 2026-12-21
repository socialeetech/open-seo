import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { setPageScoreSchedule } from "@/serverFunctions/pageScore";
import {
  SCORE_FREQUENCIES,
  SCORE_FREQUENCY_LABELS,
  type ScoreFrequency,
} from "@/shared/gbp/scoreSchedule";
import {
  pageScoreScheduleKey,
  pageScoreScheduleQuery,
} from "./pageScoreQueries";

function dayLabel(day: string) {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** How often every page is re-scored on its own. Free (it reads numbers we
 *  already keep), so it defaults to the 1st of each month. */
export function PageScoreSchedule({ projectId }: { projectId: string }) {
  const client = useQueryClient();
  const query = useQuery(pageScoreScheduleQuery(projectId));
  const save = useMutation({
    mutationFn: (frequency: ScoreFrequency) =>
      setPageScoreSchedule({ data: { projectId, frequency } }),
    onSuccess: (next) => {
      client.setQueryData(pageScoreScheduleKey(projectId), next);
      toast.success("Scoring frequency saved");
    },
    onError: (error) => toast.error(getStandardErrorMessage(error)),
  });
  const data = query.data;
  if (!data) return null;
  return (
    <div className="grid gap-1 text-[13px]">
      <label className="flex flex-wrap items-center gap-2">
        <span className="font-medium">Re-score pages</span>
        <select
          className="o-input"
          value={data.frequency}
          disabled={save.isPending}
          onChange={(event) => {
            const next = SCORE_FREQUENCIES.find(
              (f) => f === event.currentTarget.value,
            );
            if (next) save.mutate(next);
          }}
        >
          {SCORE_FREQUENCIES.map((f) => (
            <option key={f} value={f}>
              {SCORE_FREQUENCY_LABELS[f]}
            </option>
          ))}
        </select>
      </label>
      <p className="o-hint">
        {data.frequency === "off"
          ? "Nothing runs on its own. Press Score all pages to score; PageSpeed testing then runs in the background once a schedule is on."
          : `Free: it reads numbers OpenSEO already keeps, with no outside calls. ${
              data.nextRun ? `Next round starts ${dayLabel(data.nextRun)}.` : ""
            }`}
        {data.speed && data.speed.total > 0
          ? ` PageSpeed has tested ${data.speed.tested} of ${data.speed.total} pages this round${
              data.speed.tested < data.speed.total
                ? ", a few every 5 minutes. Scores are taken again once it has been through them all."
                : "."
            }`
          : ""}
      </p>
    </div>
  );
}
