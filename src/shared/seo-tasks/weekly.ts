import { sort } from "remeda";
import { pathOf } from "@/shared/seo-plan/ctr";
import { totalsByPage } from "@/shared/seo-plan/aggregate";
import type { Row } from "@/shared/seo-plan/types";
import { impactOf, measure } from "./impact";
import type { StoredTask } from "./types";

// The week on one screen: what worked, what needs fixing, and what is waiting
// on a yes from a person. Three of each, so it gets read.

const SIZE = 3;
const DAY = 86_400_000;
/** Older work has been judged already. */
const PROOF_DAYS = 90;
const MIN_MOVE = 5;
const MIN_MOVE_SHARE = 0.2;

type Point = { key: string; title: string; detail: string };

export type WeeklyBrief = {
  wins: Point[];
  problems: Point[];
  approvals: Array<Point & { taskId: string; draftUrl: string | null }>;
  /** All that are waiting, including those past the first three. */
  approvalsWaiting: number;
};

const clicks = (n: number) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? "click" : "clicks"}`;

function pageMoves(rows: Row[], previous: Row[]) {
  const before = totalsByPage(previous);
  const now = totalsByPage(rows);
  const pages = new Set([...before.keys(), ...now.keys()]);
  const moves = [...pages].flatMap((page) => {
    const was = before.get(page)?.clicks ?? 0;
    const is = now.get(page)?.clicks ?? 0;
    const change = is - was;
    const big =
      Math.abs(change) >= Math.max(MIN_MOVE, Math.max(was, 1) * MIN_MOVE_SHARE);
    return big ? [{ page, was, is, change }] : [];
  });
  return sort(moves, (a, b) => Math.abs(b.change) - Math.abs(a.change)).map(
    (m) => ({
      up: m.change > 0,
      key: `page:${m.page}`,
      title: `${pathOf(m.page)} ${m.change > 0 ? "gained" : "lost"} ${clicks(Math.abs(m.change))}`,
      detail: `${m.was} to ${m.is}, last 28 days against the 28 before.`,
    }),
  );
}

export function weeklyBrief(input: {
  tasks: StoredTask[];
  /** Search Console rows for the last 28 days and the 28 before, or null when
   *  it couldn't be read. */
  search: {
    rows: Row[];
    previous: Row[];
    range: { start: string; end: string };
  } | null;
  /** Google sources whose sign-in has ended. */
  reconnect: string[];
  now: Date;
}): WeeklyBrief {
  const { tasks, search, now } = input;
  const today = now.toISOString().slice(0, 10);
  const daysSince = (iso: string) =>
    (now.getTime() - new Date(iso).getTime()) / DAY;

  const proven = tasks.flatMap((task) => {
    if (task.status !== "done" || !task.doneAt || !task.url || !search)
      return [];
    if (daysSince(task.doneAt) > PROOF_DAYS) return [];
    const impact = impactOf(
      task.baseline,
      measure(search.rows, task.url, task.query, search.range),
      task.doneAt,
      now,
    );
    return impact?.ready ? [{ task, impact }] : [];
  });
  const proof = (verdict: "up" | "down") =>
    sort(
      proven.filter((p) => p.impact.verdict === verdict),
      (a, b) => Math.abs(b.impact.clicks) - Math.abs(a.impact.clicks),
    ).map(({ task, impact }) => ({
      key: `task:${task.id}`,
      title: task.title,
      detail: `Done ${task.doneAt?.slice(0, 10)}. ${impact.clicks >= 0 ? "Up" : "Down"} ${clicks(Math.abs(impact.clicks))} against the 28 days before the change.`,
    }));

  const moves = search ? pageMoves(search.rows, search.previous) : [];
  const points = (up: boolean) =>
    moves
      .filter((m) => m.up === up)
      .map(({ key, title, detail }) => ({ key, title, detail }));

  const finished = tasks.filter(
    (t) =>
      t.status === "done" &&
      !t.autoResolved &&
      t.doneAt &&
      daysSince(t.doneAt) <= 7,
  );
  const live = tasks.filter((t) => t.status === "open" || t.status === "doing");
  const late = sort(
    live.filter((t) => t.dueDate !== null && t.dueDate < today),
    (a, b) => b.priority - a.priority,
  );
  const waiting = sort(
    live.filter((t) => t.approval === "requested"),
    (a, b) => b.priority - a.priority,
  );

  /** What the drop watch filed. */
  const found = (type: string) =>
    live
      .filter((t) => t.type === type)
      .map((t) => ({ key: `drop:${t.id}`, title: t.title, detail: t.detail }));
  return {
    wins: [
      ...proof("up"),
      ...points(true),
      ...(finished.length > 0
        ? [
            {
              key: "finished",
              title: `${finished.length} ${finished.length === 1 ? "task" : "tasks"} finished this week`,
              detail: finished
                .slice(0, SIZE)
                .map((t) => t.title)
                .join("; "),
            },
          ]
        : []),
    ].slice(0, SIZE),
    problems: [
      ...found("search_spam"),
      ...input.reconnect.map((name) => ({
        key: `reconnect:${name}`,
        title: `Reconnect ${name}`,
        detail:
          "Google no longer accepts the saved sign-in, so its numbers have stopped.",
      })),
      ...found("search_drop"),
      ...late.map((t) => ({
        key: `late:${t.id}`,
        title: `Overdue: ${t.title}`,
        detail: `Due ${t.dueDate}${t.assignee ? `, with ${t.assignee}` : ", with nobody on it"}.`,
      })),
      ...proof("down"),
      ...points(false),
    ].slice(0, SIZE),
    approvals: waiting.slice(0, SIZE).map((t) => ({
      key: `approve:${t.id}`,
      taskId: t.id,
      title: t.title,
      detail: t.proposal ?? "A draft is ready to review.",
      draftUrl: t.draftUrl,
    })),
    approvalsWaiting: waiting.length,
  };
}
