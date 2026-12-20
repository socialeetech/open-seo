import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import {
  getGbpScoreSchedule,
  setGbpScoreSchedule,
} from "@/serverFunctions/gbp";
import {
  SCORE_FREQUENCIES,
  SCORE_FREQUENCY_LABELS,
  type ScoreFrequency,
} from "@/shared/gbp/scoreSchedule";

const scheduleKey = (projectId: string) =>
  ["localSeo", projectId, "gbp", "score-schedule"] as const;

function dayLabel(day: string) {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** How often every linked profile is re-read and scored on its own. Free
 *  (Google's own data), so it defaults to the 1st of each month. */
export function GbpScoreSchedule({ projectId }: { projectId: string }) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: scheduleKey(projectId),
    queryFn: () => getGbpScoreSchedule({ data: { projectId } }),
    retry: false,
  });
  const save = useMutation({
    mutationFn: (frequency: ScoreFrequency) =>
      setGbpScoreSchedule({ data: { projectId, frequency } }),
    onSuccess: (next) => {
      client.setQueryData(scheduleKey(projectId), next);
      toast.success("Scoring frequency saved");
    },
    onError: (error) => toast.error(getStandardErrorMessage(error)),
  });
  const data = query.data;
  if (!data) return null;
  const inProgress = data.total > 0 && data.read > 0 && !data.roundDone;
  return (
    <div className="grid gap-1 text-[13px]">
      <label className="flex flex-wrap items-center gap-2">
        <span className="font-medium">Re-score profiles</span>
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
          ? "Scores only change when you score a profile by hand."
          : `Free, it only reads Google. ${
              inProgress
                ? `This round: ${data.read} of ${data.total} read. `
                : ""
            }${data.nextRun ? `Next round starts ${dayLabel(data.nextRun)}.` : ""}`}
      </p>
    </div>
  );
}
