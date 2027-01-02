import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CheckCircleIcon, WarningIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import {
  Btn,
  btnClass,
  Panel,
  PanelHead,
  SectionMessage,
} from "@/client/components/optic";
import { addSeoTask } from "@/serverFunctions/seoTasks";
import { int } from "@/shared/cro/stats";
import type { CroSearch } from "./queries";
import { STAGE_LABEL, type Cause, type Stage } from "@/shared/cro/types";

const CONFIDENCE: Record<Cause["confidence"], string> = {
  strong: "Your numbers show this",
  likely: "Likely",
  check: "Worth a look",
};
const CATEGORY = {
  measure: "technical",
  arrive: "onpage",
  look: "content",
  decide: "content",
  act: "technical",
} as const satisfies Record<Stage, string>;

/** Root causes, costliest first. Each can become a task for someone. */
export function CauseList({
  projectId,
  causes,
  siteUrl,
  title = "Why visitors don't convert",
  empty,
  openPages,
  days,
  unread = false,
  reading = false,
}: {
  projectId: string;
  causes: Cause[];
  /** Makes a cause's path a full address for its task. */
  siteUrl: string;
  title?: string;
  empty: string;
  /** Link each cause to its page's own diagnosis. */
  openPages?: CroSearch;
  days: number;
  /** Part of what the causes rest on couldn't be read: no all-clear. */
  unread?: boolean;
  /** More may still come. */
  reading?: boolean;
}) {
  return (
    <Panel labelledBy="cro-causes">
      <PanelHead id="cro-causes" title={title} count={causes.length} />
      {causes.length === 0 ? (
        <SectionMessage
          icon={unread ? WarningIcon : CheckCircleIcon}
          tone={unread ? "warn" : "ok"}
          title={unread ? "Not enough to go on yet" : "Nothing stands out"}
          divider
        >
          {empty}
        </SectionMessage>
      ) : (
        <>
          <p className="px-[var(--o-pad)] pb-3 text-[13px] text-[var(--o-ink-2)]">
            Costliest first. One lost visitor can count under several causes, so
            the numbers don&rsquo;t add up to a total.
          </p>
          <ol className="divide-y divide-[var(--o-line)] border-t border-[var(--o-line)]">
            {causes.map((cause, i) => (
              <CauseItem
                key={cause.id}
                rank={i + 1}
                cause={cause}
                projectId={projectId}
                siteUrl={siteUrl}
                openPages={openPages}
                days={days}
              />
            ))}
          </ol>
        </>
      )}
      {reading ? (
        <p
          className="border-t border-[var(--o-line)] px-[var(--o-pad)] py-4 text-[13px] text-[var(--o-ink-2)]"
          role="status"
        >
          Still reading your busiest pages for price, delivery, returns and
          reviews.
        </p>
      ) : null}
    </Panel>
  );
}

function CauseItem({
  cause,
  rank,
  projectId,
  siteUrl,
  openPages,
  days,
}: {
  cause: Cause;
  rank: number;
  projectId: string;
  siteUrl: string;
  openPages?: CroSearch;
  days: number;
}) {
  const client = useQueryClient();
  const add = useMutation({
    mutationFn: () =>
      addSeoTask({
        data: {
          projectId,
          title: cause.title.slice(0, 240),
          detail: [cause.detail, ...cause.evidence].join("\n").slice(0, 800),
          steps: cause.fixes,
          category: CATEGORY[cause.stage],
          url: cause.url ? new URL(cause.url, siteUrl).href : null,
          priority:
            cause.confidence === "strong"
              ? 90
              : cause.confidence === "likely"
                ? 75
                : 50,
        },
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["seoLab"] });
      toast.success("Added to the action plan");
    },
  });
  return (
    <li className="grid gap-2 px-[var(--o-pad)] py-4 text-[13px]">
      <div className="flex flex-wrap items-center gap-2 text-[12px] text-[var(--o-ink-2)]">
        <span className="font-medium text-[var(--o-ink)]">
          {STAGE_LABEL[cause.stage]}
        </span>
        <span>{CONFIDENCE[cause.confidence]}</span>
        {cause.lost !== null && cause.lost >= 1 ? (
          <span>
            About {int(cause.lost)} sales or leads lost in {days} days
          </span>
        ) : null}
      </div>
      <h3 className="text-[15px] font-medium break-words">
        {rank}. {cause.title}
      </h3>
      <p className="max-w-[75ch] text-[var(--o-ink-2)]">{cause.detail}</p>
      {cause.evidence.length > 0 ? (
        <ul className="grid max-w-[90ch] gap-1 text-[var(--o-ink-2)]">
          {cause.evidence.map((line) => (
            <li key={line} className="break-words">
              - {line}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="grid max-w-[75ch] gap-1">
        <b className="font-medium">What to do</b>
        <ul className="grid gap-1">
          {cause.fixes.map((fix) => (
            <li key={fix}>- {fix}</li>
          ))}
        </ul>
      </div>
      <div className="flex flex-wrap gap-2 pt-1">
        {openPages && cause.url ? (
          <Link
            to="/p/$projectId/conversions"
            params={{ projectId }}
            search={{ ...openPages, page: cause.url }}
            className={btnClass("secondary", "sm")}
          >
            Open this page&rsquo;s diagnosis
          </Link>
        ) : null}
        <Btn
          size="sm"
          pending={add.isPending}
          disabled={add.isSuccess}
          onClick={() => add.mutate()}
        >
          {add.isSuccess ? "In the action plan" : "Add to action plan"}
        </Btn>
      </div>
    </li>
  );
}
