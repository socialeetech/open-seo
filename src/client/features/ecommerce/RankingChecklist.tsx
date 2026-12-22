import { Link } from "@tanstack/react-router";
import { Panel, PanelHead } from "@/client/components/optic";
import {
  CHECKLIST,
  checklistProgress,
  type ChecklistGroup,
  type ChecklistState,
} from "@/shared/ecommerce/rankingChecklist";

const GROUPS: ChecklistGroup[] = ["Feed and listings", "Product pages", "Site"];

const BADGE: Record<ChecklistState, string> = {
  done: "Done",
  todo: "To do",
  check: "Check by hand",
};

const TONE: Record<ChecklistState, string> = {
  done: "text-[#15803d]",
  todo: "text-[#b45309]",
  check: "text-[var(--o-ink-2)]",
};

/** What a store does to rank without ads. Numbers settle some lines. */
export function RankingChecklist({
  projectId,
  states,
}: {
  projectId: string;
  states: Record<string, ChecklistState>;
}) {
  const progress = checklistProgress(states);
  const open = (where: string | undefined) => {
    switch (where) {
      case "action_plan":
        return (
          <Link
            to="/p/$projectId/action-plan"
            params={{ projectId }}
            className="underline"
          >
            Open in the Action plan
          </Link>
        );
      case "page_speed":
        return (
          <Link
            to="/p/$projectId/page-speed"
            params={{ projectId }}
            className="underline"
          >
            Open Page speed
          </Link>
        );
      case "google":
        return (
          <Link
            to="/p/$projectId/ecommerce-google"
            params={{ projectId }}
            className="underline"
          >
            Open Google Merchant Center
          </Link>
        );
      case "bing":
        return (
          <Link
            to="/p/$projectId/ecommerce-bing"
            params={{ projectId }}
            className="underline"
          >
            Open Bing Merchant Center
          </Link>
        );
      default:
        return null;
    }
  };
  return (
    <Panel>
      <PanelHead
        title="How to rank a store without ads"
        count={`${progress.done} done, ${progress.todo} to do, ${progress.check} to check`}
      />
      <p className="o-hint mb-2">
        Lines marked Done or To do are judged from the feed numbers. The rest
        need someone to look. Product page jobs appear in the Action plan, where
        they are tracked and close themselves once fixed.
      </p>
      {GROUPS.map((group) => (
        <div key={group} className="mb-3">
          <h3 className="mb-1 text-[12px] font-medium text-[var(--o-ink-2)]">
            {group}
          </h3>
          <ul className="divide-y divide-[var(--o-line)]">
            {CHECKLIST.filter((item) => item.group === group).map((item) => {
              const state = states[item.id] ?? "check";
              return (
                <li key={item.id} className="py-2 text-[13px]">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-medium">{item.title}</span>
                    <span className={`shrink-0 text-[12px] ${TONE[state]}`}>
                      {BADGE[state]}
                    </span>
                  </div>
                  <p className="text-[var(--o-ink-2)]">{item.why}</p>
                  <p>{item.how}</p>
                  {item.where ? (
                    <p className="mt-0.5">{open(item.where)}</p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </Panel>
  );
}
