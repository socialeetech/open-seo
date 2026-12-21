import { CaretDownIcon, CaretRightIcon } from "@phosphor-icons/react";
import type { listPageScores } from "@/serverFunctions/pageScore";
import { pathOf } from "@/client/features/seo-lab/pageLabels";
import { PageScoreDetail } from "./PageScoreDetail";
import { scoreTone } from "./pageScoreQueries";

type Row = Awaited<ReturnType<typeof listPageScores>>["pages"][number];

/** One page in the list. Opening it shows the checks and fixes under it. */
export function PageRow({
  projectId,
  row,
  open,
  onToggle,
}: {
  projectId: string;
  row: Row;
  open: boolean;
  onToggle: () => void;
}) {
  const Caret = open ? CaretDownIcon : CaretRightIcon;
  return (
    <>
      <tr className="align-top">
        <td className="py-1.5 pr-3">
          <button
            type="button"
            className="flex items-start gap-1 text-left"
            aria-expanded={open}
            onClick={onToggle}
          >
            <Caret aria-hidden className="mt-0.5 shrink-0" />
            <span>
              <span className="block font-medium">{row.title}</span>
              <span className="block text-[12px] text-[var(--o-ink-3)]">
                {pathOf(row.url)}
              </span>
            </span>
          </button>
        </td>
        <td className="py-1.5 pr-3 tabular-nums">
          <span className={`o-gbs-score-chip ${scoreTone(row.score)}`}>
            {row.score}
          </span>
        </td>
        <td className="py-1.5 pr-3 tabular-nums">
          {row.change === null
            ? "-"
            : `${row.change > 0 ? "+" : ""}${row.change} pts`}
        </td>
        <td className="py-1.5 text-[12px] text-[var(--o-ink-2)]">
          {row.weakest?.label ?? "-"}
        </td>
      </tr>
      {open ? (
        <tr>
          <td colSpan={4} className="pb-3">
            <PageScoreDetail projectId={projectId} page={row.page} />
          </td>
        </tr>
      ) : null}
    </>
  );
}
