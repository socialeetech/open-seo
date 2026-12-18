import { useState } from "react";
import {
  CATEGORIES,
  CATEGORY_LABEL,
  type TaskCategory,
} from "@/shared/seo-tasks/types";

type Props = {
  busy: boolean;
  failed: boolean;
  defaultCategory: TaskCategory;
  onAdd: (input: {
    title: string;
    detail: string;
    steps: string[];
    category: TaskCategory;
    url: string | null;
    priority: number;
  }) => Promise<unknown>;
  onClose: () => void;
};

const PRIORITIES = [
  { label: "High", value: 80 },
  { label: "Medium", value: 60 },
  { label: "Low", value: 40 },
] as const;

/** A task the team writes themselves, kept alongside the generated ones. */
export function AddTaskForm({
  busy,
  failed,
  defaultCategory,
  onAdd,
  onClose,
}: Props) {
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [steps, setSteps] = useState("");
  const [url, setUrl] = useState("");
  const [category, setCategory] = useState<TaskCategory>(defaultCategory);
  const [priority, setPriority] = useState<number>(60);

  const submit = async () => {
    await onAdd({
      title,
      detail,
      steps: steps.split("\n"),
      category,
      url: url.trim() || null,
      priority,
    });
    onClose();
  };

  return (
    <form
      className="grid gap-2 rounded-lg border border-[var(--o-line)] p-3"
      onSubmit={(e) => {
        e.preventDefault();
        void submit().catch(() => undefined);
      }}
    >
      <h3 className="text-[13px] font-semibold">Add your own task</h3>
      <input
        className="o-input"
        aria-label="Task"
        placeholder="What needs doing? e.g. Write a case study for the solar client"
        value={title}
        maxLength={240}
        onChange={(e) => setTitle(e.target.value)}
      />
      <textarea
        className="o-input"
        aria-label="Why it matters"
        placeholder="Why it matters (optional)"
        rows={2}
        maxLength={800}
        value={detail}
        onChange={(e) => setDetail(e.target.value)}
      />
      <textarea
        className="o-input"
        aria-label="Steps"
        placeholder="Steps, one per line (optional)"
        rows={3}
        value={steps}
        onChange={(e) => setSteps(e.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        <input
          className="o-input min-w-[220px] flex-1"
          aria-label="Page address"
          placeholder="Page address (optional)"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <select
          className="o-input o-sm"
          aria-label="Area"
          value={category}
          onChange={(e) => {
            const next = CATEGORIES.find((c) => c === e.target.value);
            if (next) setCategory(next);
          }}
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABEL[c]}
            </option>
          ))}
        </select>
        <select
          className="o-input o-sm"
          aria-label="Priority"
          value={priority}
          onChange={(e) => setPriority(Number(e.target.value))}
        >
          {PRIORITIES.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label} priority
            </option>
          ))}
        </select>
      </div>
      {failed ? (
        <p className="o-status-error">Couldn't add that task. Try again.</p>
      ) : null}
      <div className="flex gap-2">
        <button
          type="submit"
          className="o-btn o-sm o-btn-primary"
          disabled={busy || title.trim().length < 3}
        >
          {busy ? "Adding..." : "Add task"}
        </button>
        <button
          type="button"
          className="o-btn o-sm o-btn-secondary"
          onClick={onClose}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
