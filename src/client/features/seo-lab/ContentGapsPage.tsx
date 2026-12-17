import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileDashedIcon, WarningIcon } from "@phosphor-icons/react";
import {
  ExportMenu,
  PageFrame,
  PageHead,
  Panel,
  SectionMessage,
} from "@/client/components/optic";
import { exportRows } from "@/client/lib/exportRows";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import {
  findGaps,
  summarizeGaps,
  type GapFunnel,
  type GapRelevance,
  type GapRow,
  type GapStatus,
} from "@/shared/content-gaps/contentGaps";
import { pathOf } from "./pageLabels";
import { contentGapsQuery } from "./seoLabQueries";

const FILTERS: Array<{ id: GapStatus | "all"; label: string }> = [
  { id: "gap", label: "No page" },
  { id: "weak", label: "Only mentioned" },
  { id: "covered", label: "Covered" },
  { id: "all", label: "All" },
];
const RELEVANCE_IDS: GapRelevance[] = ["on_topic", "learner", "unrelated"];
const RELEVANCE_LABEL: Record<GapRelevance, string> = {
  on_topic: "About your site",
  learner: "Learners and job seekers",
  unrelated: "Unrelated",
};
const FUNNEL_LABEL: Record<GapFunnel, string> = {
  bottom: "Ready to hire",
  middle: "Comparing",
  top: "Learning",
};
const FUNNEL_CLASS: Record<GapFunnel, string> = {
  bottom: "font-medium text-[#15803d]",
  middle: "text-[#b45309]",
  top: "text-[var(--o-ink-3)]",
};
const STATUS_LABEL: Record<GapStatus, string> = {
  gap: "No page",
  weak: "Only mentioned",
  covered: "Covered",
};
const STATUS_CLASS: Record<GapStatus, string> = {
  gap: "font-medium text-[#dc2626]",
  weak: "font-medium text-[#b45309]",
  covered: "text-[var(--o-ink-2)]",
};

/** Keywords people search for that the site has no page for. */
export function ContentGapsPage({ projectId }: { projectId: string }) {
  const query = useQuery(contentGapsQuery(projectId));
  const rows = useMemo(
    () => (query.data ? findGaps(query.data.keywords, query.data.pages) : null),
    [query.data],
  );
  return (
    <PageFrame
      head={
        <PageHead
          title="Content gaps"
          description="Keywords with monthly searches that none of this site's pages are about."
        />
      }
    >
      <div className="grid gap-4">
        {query.isPending ? (
          <p className="o-hint">Reading the site's pages...</p>
        ) : null}
        {query.isError ? (
          <Panel>
            <SectionMessage
              icon={WarningIcon}
              tone="warn"
              title="Couldn't read the site"
            >
              {getStandardErrorMessage(query.error)}
            </SectionMessage>
          </Panel>
        ) : null}
        {rows && query.data ? (
          <Body
            rows={rows}
            pageCount={query.data.pages.length}
            capped={query.data.capped}
          />
        ) : null}
      </div>
    </PageFrame>
  );
}

function Body({
  rows,
  pageCount,
  capped,
}: {
  rows: GapRow[];
  pageCount: number;
  capped: boolean;
}) {
  const [filter, setFilter] = useState<GapStatus | "all">("gap");
  const [relevance, setRelevance] = useState<GapRelevance>("on_topic");
  const summary = summarizeGaps(rows);
  const counts = {
    on_topic: rows.filter((r) => r.relevance === "on_topic").length,
    learner: rows.filter((r) => r.relevance === "learner").length,
    unrelated: rows.filter((r) => r.relevance === "unrelated").length,
  };
  const inScope = rows.filter((r) => r.relevance === relevance);
  const shown =
    filter === "all" ? inScope : inScope.filter((r) => r.status === filter);

  if (rows.length === 0) {
    return (
      <Panel>
        <SectionMessage
          icon={FileDashedIcon}
          size="page"
          title="No keywords yet"
        >
          Research keywords for this project first. Every keyword that has
          monthly searches is checked here against the site's {pageCount} pages.
        </SectionMessage>
      </Panel>
    );
  }
  const exportAll = (format: "csv" | "excel" | "sheets") =>
    exportRows({
      format,
      feature: "content-gaps",
      filename: "content-gaps",
      headers: [
        "Keyword",
        "Monthly searches",
        "Difficulty",
        "Intent",
        "Stage",
        "Status",
        "Closest page",
        "What to do",
      ],
      rows: inScope.map((r) => [
        r.keyword,
        r.volume,
        r.difficulty ?? "",
        r.intent ?? "",
        FUNNEL_LABEL[r.funnel],
        STATUS_LABEL[r.status],
        r.page?.url ?? "",
        r.advice,
      ]),
    });

  return (
    <Panel labelledBy="gaps-list">
      <div className="mb-3 grid gap-3 sm:grid-cols-3">
        <Stat
          label="Keywords with no page"
          value={summary.gap}
          note={`${summary.gapVolume.toLocaleString()} searches a month`}
        />
        <Stat
          label="Only mentioned in passing"
          value={summary.weak}
          note={`${summary.weakVolume.toLocaleString()} searches a month`}
        />
        <Stat
          label="Covered"
          value={summary.covered}
          note={`${pageCount} pages read`}
        />
      </div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Show" className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`o-btn o-sm ${filter === f.id ? "o-btn-primary" : "o-btn-secondary"}`}
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-1.5 text-[12px] text-[var(--o-ink-2)]">
          Keywords
          <select
            className="o-input o-sm"
            value={relevance}
            onChange={(e) => {
              const next = RELEVANCE_IDS.find((id) => id === e.target.value);
              if (next) setRelevance(next);
            }}
          >
            {RELEVANCE_IDS.map((id) => (
              <option key={id} value={id}>
                {RELEVANCE_LABEL[id]} ({counts[id]})
              </option>
            ))}
          </select>
        </label>
        <div className="ml-auto">
          <ExportMenu label="Export" onExport={exportAll} />
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-[13px]" id="gaps-list">
          <thead className="text-left text-[12px] text-[var(--o-ink-2)]">
            <tr>
              <th className="py-2 pr-3 font-medium">Keyword</th>
              <th className="py-2 pr-3 text-right font-medium">Searches</th>
              <th className="py-2 pr-3 text-right font-medium">Difficulty</th>
              <th className="py-2 pr-3 font-medium">Stage</th>
              <th className="py-2 pr-3 font-medium">Status</th>
              <th className="py-2 font-medium">What to do</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.keyword} className="align-top">
                <td className="py-1.5 pr-3 font-medium">{r.keyword}</td>
                <td className="py-1.5 pr-3 text-right tabular-nums">
                  {r.volume.toLocaleString()}
                </td>
                <td className="py-1.5 pr-3 text-right tabular-nums">
                  {r.difficulty ?? "-"}
                </td>
                <td className={`py-1.5 pr-3 ${FUNNEL_CLASS[r.funnel]}`}>
                  {FUNNEL_LABEL[r.funnel]}
                </td>
                <td className={`py-1.5 pr-3 ${STATUS_CLASS[r.status]}`}>
                  {STATUS_LABEL[r.status]}
                </td>
                <td className="py-1.5 text-[var(--o-ink-2)]">
                  {r.advice}
                  {r.page && r.status !== "gap" ? (
                    <a
                      className="ml-1 underline"
                      href={r.page.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {pathOf(r.page.url)}
                    </a>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="o-hint">
        Keywords are first sorted by whether they match what the site is about:
        the words must appear in the headings of several pages. Course, job and
        template searches are split out because those searchers rarely hire an
        agency. Rows are ordered by funnel stage: people ready to hire first,
        then people comparing options, then people learning. A keyword counts as
        covered when every word in it appears in a page's title, address or
        headings. It's matched on words, not meaning, so check a few before
        writing. Demand comes from keywords you've already researched, so
        research more to widen the list.
        {capped ? " The site is large, so only the first pages were read." : ""}
      </p>
    </Panel>
  );
}

function Stat({
  label,
  value,
  note,
}: {
  label: string;
  value: number;
  note: string;
}) {
  return (
    <div>
      <div className="text-[12px] text-[var(--o-ink-2)]">{label}</div>
      <div className="text-[22px] font-semibold tabular-nums">{value}</div>
      <div className="text-[12px] text-[var(--o-ink-3)]">{note}</div>
    </div>
  );
}
