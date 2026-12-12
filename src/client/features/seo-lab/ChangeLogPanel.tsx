import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Btn,
  Panel,
  PanelHead,
  SectionMessage,
} from "@/client/components/optic";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { addChange, deleteChange } from "@/serverFunctions/seoLab";
import { CHANGE_CATEGORIES, type ChangeCategory } from "@/types/schemas/seoLab";
import { changesQuery } from "./seoLabQueries";
import { ClockCounterClockwiseIcon } from "@phosphor-icons/react";

const todayIso = () => new Date().toISOString().slice(0, 10);

export function ChangeLogPanel({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const changes = useQuery(changesQuery(projectId));
  const [changeDate, setChangeDate] = useState(todayIso());
  const [url, setUrl] = useState("");
  const [category, setCategory] = useState<ChangeCategory>("content");
  const [summary, setSummary] = useState("");

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["seoLab"] });

  const add = useMutation({
    mutationFn: () =>
      addChange({
        data: {
          projectId,
          changeDate,
          url: url.trim() === "" ? null : url.trim(),
          category,
          summary,
        },
      }),
    onSuccess: async () => {
      setSummary("");
      setUrl("");
      await refresh();
    },
    onError: (error) => toast.error(getStandardErrorMessage(error)),
  });

  const remove = useMutation({
    mutationFn: (changeId: string) =>
      deleteChange({ data: { projectId, changeId } }),
    onSuccess: refresh,
    onError: (error) => toast.error(getStandardErrorMessage(error)),
  });

  return (
    <Panel labelledBy="lab-changes">
      <PanelHead
        id="lab-changes"
        title="Change log"
        count={changes.data?.length}
      />
      <p className="o-hint">
        Write down what shipped and the day it went live. When a graph steps up
        or down, this is where you look first.
      </p>
      <form
        className="grid gap-3 sm:grid-cols-[150px_1fr_160px]"
        onSubmit={(event) => {
          event.preventDefault();
          add.mutate();
        }}
      >
        <label className="grid gap-1 text-[12px]">
          Went live
          <input
            className="o-input"
            type="date"
            max={todayIso()}
            value={changeDate}
            onChange={(e) => setChangeDate(e.target.value)}
            required
          />
        </label>
        <label className="grid gap-1 text-[12px]">
          Page (leave empty for a site-wide change)
          <input
            className="o-input"
            type="url"
            placeholder="https://example.com/page"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
        </label>
        <label className="grid gap-1 text-[12px]">
          Type
          <select
            className="o-input"
            value={category}
            onChange={(e) =>
              setCategory(
                CHANGE_CATEGORIES.find((x) => x === e.target.value) ??
                  "content",
              )
            }
          >
            {CHANGE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-[12px] sm:col-span-3">
          What changed
          <input
            className="o-input"
            value={summary}
            maxLength={1000}
            minLength={3}
            placeholder="Rewrote the title and H1, added a price table"
            onChange={(e) => setSummary(e.target.value)}
            required
          />
        </label>
        <div className="sm:col-span-3">
          <Btn type="submit" variant="primary" pending={add.isPending}>
            Log change
          </Btn>
        </div>
      </form>
      {changes.data && changes.data.length === 0 ? (
        <SectionMessage
          icon={ClockCounterClockwiseIcon}
          title="Nothing logged yet"
          divider
        >
          Start with the last big thing that changed: a redesign, a plugin
          switch, a batch of new pages.
        </SectionMessage>
      ) : (
        <table className="mt-4 w-full text-[13px]">
          <tbody>
            {changes.data?.map((change) => (
              <tr key={change.id} className="align-top">
                <td className="py-2 pr-3 whitespace-nowrap">
                  {change.changeDate}
                </td>
                <td className="py-2 pr-3 text-[var(--o-ink-2)]">
                  {change.createdBy === "wordpress"
                    ? "WordPress"
                    : change.category}
                </td>
                <td className="py-2 pr-3">
                  {change.summary}
                  <div className="break-all text-[12px] text-[var(--o-ink-3)]">
                    {change.url ?? "Whole site"}
                  </div>
                </td>
                <td className="py-2 text-right">
                  <Btn
                    variant="quiet"
                    size="sm"
                    onClick={() => remove.mutate(change.id)}
                  >
                    Delete
                  </Btn>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}
