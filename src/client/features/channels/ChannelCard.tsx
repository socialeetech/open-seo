import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Panel, PanelHead, Spinner } from "@/client/components/optic";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import {
  CHANNEL_STATUSES,
  FIELDS,
  STATUS_LABEL,
  previousMonth,
  type Channel,
  type ChannelStatus,
  type Entry,
  type Field,
  type Profile,
} from "@/shared/channels/channels";
import {
  removeChannelMetric,
  saveChannelMetric,
  saveChannelProfile,
} from "@/serverFunctions/channels";
import { MerchantConnect } from "./MerchantConnect";
import { channelsQuery, monthLabel } from "./channelsQuery";

const count = (n: number | null) =>
  n === null ? "-" : n.toLocaleString("en-IN");

function parse(text: string): number | null | "bad" {
  const clean = text.replace(/[,\s]/g, "");
  if (clean === "") return null;
  const n = Number(clean);
  return Number.isInteger(n) && n >= 0 ? n : "bad";
}

function ProfileForm({
  projectId,
  channel,
  profile,
}: {
  projectId: string;
  channel: Channel;
  profile: Profile | null;
}) {
  const client = useQueryClient();
  const [status, setStatus] = useState<ChannelStatus>(
    profile?.status ?? "not_started",
  );
  const [account, setAccount] = useState(profile?.account ?? "");
  const [note, setNote] = useState(profile?.note ?? "");
  const save = useMutation({
    mutationFn: () =>
      saveChannelProfile({
        data: {
          projectId,
          channel: channel.id,
          status,
          account: account.trim() || null,
          note: note.trim() || null,
        },
      }),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: channelsQuery(projectId).queryKey }),
  });
  return (
    <div className="grid gap-2 md:grid-cols-[180px_1fr_1fr_auto]">
      <select
        className="o-input"
        aria-label={`Status of ${channel.name}`}
        value={status}
        onChange={(e) => {
          const next = CHANNEL_STATUSES.find((s) => s === e.target.value);
          if (next) setStatus(next);
        }}
      >
        {CHANNEL_STATUSES.map((s) => (
          <option key={s} value={s}>
            {STATUS_LABEL[s]}
          </option>
        ))}
      </select>
      <input
        className="o-input"
        placeholder="Account or ID, if any"
        aria-label={`${channel.name} account`}
        value={account}
        onChange={(e) => setAccount(e.target.value)}
      />
      <input
        className="o-input"
        placeholder="Note"
        aria-label={`${channel.name} note`}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <button
        type="button"
        className="o-btn o-sm o-btn-secondary"
        disabled={save.isPending}
        onClick={() => save.mutate()}
      >
        {save.isPending ? <Spinner /> : "Save"}
      </button>
      {save.isError ? (
        <p className="o-status-error md:col-span-4">
          {getStandardErrorMessage(save.error)}
        </p>
      ) : null}
    </div>
  );
}

function NumbersForm({
  projectId,
  channel,
  month,
}: {
  projectId: string;
  channel: Channel;
  month: string;
}) {
  const client = useQueryClient();
  const [picked, setPicked] = useState(previousMonth(month));
  const [values, setValues] = useState<Record<Field, string>>({
    views: "",
    clicks: "",
    items: "",
    issues: "",
  });
  const [problem, setProblem] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: (parsed: Record<Field, number | null>) =>
      saveChannelMetric({
        data: { projectId, channel: channel.id, month: picked, ...parsed },
      }),
    onSuccess: () => {
      setValues({ views: "", clicks: "", items: "", issues: "" });
      void client.invalidateQueries({
        queryKey: channelsQuery(projectId).queryKey,
      });
    },
  });
  const used = FIELDS.filter((f) => channel.labels[f]);
  function submit() {
    const parsed: Record<Field, number | null> = {
      views: null,
      clicks: null,
      items: null,
      issues: null,
    };
    for (const field of used) {
      const value = parse(values[field]);
      if (value === "bad") {
        setProblem("Use whole numbers only.");
        return;
      }
      parsed[field] = value;
    }
    if (Object.values(parsed).every((v) => v === null)) {
      setProblem("Enter at least one number.");
      return;
    }
    setProblem(null);
    save.mutate(parsed);
  }
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-[12px]">
          Month
          <input
            type="month"
            className="o-input"
            value={picked}
            max={month}
            onChange={(e) => setPicked(e.target.value)}
          />
        </label>
        {used.map((field) => (
          <label key={field} className="grid gap-1 text-[12px]">
            {channel.labels[field]}
            <input
              inputMode="numeric"
              className="o-input w-40"
              value={values[field]}
              onChange={(e) =>
                setValues((v) => ({ ...v, [field]: e.target.value }))
              }
            />
          </label>
        ))}
        <button
          type="button"
          className="o-btn o-sm o-btn-primary"
          disabled={save.isPending}
          onClick={submit}
        >
          {save.isPending ? <Spinner /> : "Save month"}
        </button>
      </div>
      {problem ? <p className="o-status-error">{problem}</p> : null}
      {save.isError ? (
        <p className="o-status-error">{getStandardErrorMessage(save.error)}</p>
      ) : null}
      <p className="o-hint">
        Saving a month that's already there replaces it. {channel.whereToLook}
      </p>
    </div>
  );
}

function History({
  projectId,
  channel,
  entries,
}: {
  projectId: string;
  channel: Channel;
  entries: Entry[];
}) {
  const client = useQueryClient();
  const remove = useMutation({
    mutationFn: (month: string) =>
      removeChannelMetric({
        data: { projectId, channel: channel.id, month },
      }),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: channelsQuery(projectId).queryKey }),
  });
  if (entries.length === 0) return <p className="o-hint">No numbers yet.</p>;
  const used = FIELDS.filter((f) => channel.labels[f]);
  return (
    <table className="w-full text-[13px]">
      <thead>
        <tr className="text-left text-[12px] text-[var(--o-ink-2)]">
          <th className="py-1 pr-3 font-normal">Month</th>
          {used.map((f) => (
            <th key={f} className="py-1 pr-3 font-normal">
              {channel.labels[f]}
            </th>
          ))}
          <th />
        </tr>
      </thead>
      <tbody>
        {entries.slice(0, 6).map((e) => (
          <tr key={e.month}>
            <td className="py-1 pr-3">{monthLabel(e.month)}</td>
            {used.map((f) => (
              <td key={f} className="py-1 pr-3">
                {count(e[f])}
              </td>
            ))}
            <td className="text-right">
              <button
                type="button"
                className="o-link"
                disabled={remove.isPending}
                onClick={() => remove.mutate(e.month)}
              >
                Remove
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** One channel: what it is, how to improve it, and its numbers by month. */
export function ChannelCard({
  projectId,
  channel,
  profile,
  entries,
  month,
}: {
  projectId: string;
  channel: Channel;
  profile: Profile | null;
  entries: Entry[];
  month: string;
}) {
  return (
    <Panel>
      <PanelHead title={channel.name} count={channel.group} />
      <div className="grid gap-4 text-[13px]">
        <div className="grid gap-1">
          <p>{channel.blurb}</p>
          <p className="o-hint">
            Suits: {channel.suits}
            {channel.link ? (
              <>
                {" "}
                <a
                  className="underline"
                  href={channel.link}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open it
                </a>
              </>
            ) : null}
          </p>
        </div>
        {channel.id === "google_merchant" ? (
          <MerchantConnect projectId={projectId} />
        ) : null}
        <ProfileForm
          key={`${profile?.status}:${profile?.account}:${profile?.note}`}
          projectId={projectId}
          channel={channel}
          profile={profile}
        />
        <div className="grid gap-1">
          <p className="font-medium">How to do well here</p>
          <ul className="grid list-disc gap-1 pl-5">
            {channel.improve.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        </div>
        {Object.keys(channel.labels).length > 0 ? (
          <div className="grid gap-3">
            <p className="font-medium">Numbers by month</p>
            <NumbersForm
              projectId={projectId}
              channel={channel}
              month={month}
            />
            <History
              projectId={projectId}
              channel={channel}
              entries={entries}
            />
          </div>
        ) : null}
      </div>
    </Panel>
  );
}
