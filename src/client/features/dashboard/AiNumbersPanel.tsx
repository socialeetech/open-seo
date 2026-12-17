import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatCount } from "@/client/features/search-performance/SearchPerformanceColumns";
import { weekStartOf } from "@/shared/ai-numbers/aiNumbers";
import {
  getAiNumbers,
  removeChatgptHubWeek,
  saveChatgptHubWeek,
} from "@/serverFunctions/aiNumbers";
import { DashPanel, Stat } from "./parts";

/**
 * Every AI number we can get for free, side by side: Google AI Overview
 * presence on tracked keywords, visits GA4 attributes to AI assistants, and
 * ChatGPT Business Hub figures someone types in each week (it has no export).
 */
export function AiNumbersPanel({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const key = ["aiNumbers", projectId] as const;
  const query = useQuery({
    queryKey: key,
    queryFn: () => getAiNumbers({ data: { projectId } }),
    staleTime: 10 * 60_000,
  });
  const [week, setWeek] = useState(() => weekStartOf(new Date()));
  const [shown, setShown] = useState("");
  const [clicks, setClicks] = useState("");
  const refresh = () => queryClient.invalidateQueries({ queryKey: key });
  const save = useMutation({
    mutationFn: () =>
      saveChatgptHubWeek({
        data: {
          projectId,
          weekStart: week,
          shown: Number(shown) || 0,
          clicks: Number(clicks) || 0,
        },
      }),
    onSuccess: () => {
      setShown("");
      setClicks("");
      void refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) =>
      removeChatgptHubWeek({ data: { projectId, id } }),
    onSuccess: () => void refresh(),
  });

  const data = query.data;
  return (
    <DashPanel id="ai-numbers" wide title="AI numbers">
      {query.isError ? (
        <p className="o-dash-props-msg">Couldn't load the AI numbers.</p>
      ) : !data ? (
        <p className="o-dash-props-msg">Loading…</p>
      ) : (
        <>
          <dl className="o-dash-stats">
            <Stat
              label="Keywords with a Google AI Overview"
              value={
                data.presence && data.presence.tracked > 0
                  ? `${data.presence.withOverview} of ${data.presence.tracked}`
                  : "-"
              }
            />
            <Stat
              label="Visits from AI assistants (28 days)"
              value={
                data.visits.connected ? formatCount(data.visits.total) : "-"
              }
            />
          </dl>
          {data.presence && data.presence.keywords.length > 0 ? (
            <p className="o-dash-props-msg">
              AI Overview shows for: {data.presence.keywords.join(", ")}. This
              is presence on the results page, not proof you're cited in it.
            </p>
          ) : null}
          {data.visits.connected && data.visits.sources.length > 0 ? (
            <p className="o-dash-props-msg">
              {data.visits.sources
                .map((s) => `${s.source} ${formatCount(s.sessions)}`)
                .join(" · ")}
            </p>
          ) : null}
          {!data.visits.connected ? (
            <p className="o-dash-props-msg">
              Connect Google Analytics in settings to see visits from AI tools.
            </p>
          ) : null}
          <table className="o-dash-props">
            <thead>
              <tr>
                <th>ChatGPT Business Hub, week of</th>
                <th>Times shown</th>
                <th>Clicks</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {data.hub.map((row) => (
                <tr key={row.id}>
                  <td>{row.weekStart}</td>
                  <td>{formatCount(row.shown)}</td>
                  <td>{formatCount(row.clicks)}</td>
                  <td>
                    <button
                      type="button"
                      className="o-link"
                      disabled={remove.isPending}
                      onClick={() => remove.mutate(row.id)}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="o-dash-props-add">
            <input
              type="date"
              aria-label="Week starting Monday"
              value={week}
              onChange={(e) => setWeek(e.target.value)}
            />
            <input
              type="number"
              min={0}
              aria-label="Times shown"
              placeholder="Times shown"
              value={shown}
              onChange={(e) => setShown(e.target.value)}
            />
            <input
              type="number"
              min={0}
              aria-label="Clicks"
              placeholder="Clicks"
              value={clicks}
              onChange={(e) => setClicks(e.target.value)}
            />
            <button
              type="button"
              disabled={save.isPending || !shown}
              onClick={() => save.mutate()}
            >
              Save this week
            </button>
          </div>
          {save.isError ? (
            <p className="o-dash-props-msg">
              Couldn't save. Use the Monday of the week.
            </p>
          ) : null}
        </>
      )}
    </DashPanel>
  );
}
