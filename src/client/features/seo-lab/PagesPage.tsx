import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FilesIcon, WarningIcon } from "@phosphor-icons/react";
import {
  ExportMenu,
  fmtInt,
  PageFrame,
  PageHead,
  Panel,
  PanelHead,
  SectionMessage,
} from "@/client/components/optic";
import { exportRows } from "@/client/lib/exportRows";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { PageScoreSummary } from "@/client/features/page-score/PageScoreSummary";
import {
  pageScoresQuery,
  scoreTextClass,
} from "@/client/features/page-score/pageScoreQueries";
import { PageDetail } from "./PageDetail";
import { FLAG_LABELS, formatSeconds, isFlagKey, pathOf } from "./pageLabels";
import type { listPageScores } from "@/serverFunctions/pageScore";
import type { listPageInsights } from "@/serverFunctions/seoLab";
import { pageListQuery } from "./seoLabQueries";

type PageList = Awaited<ReturnType<typeof listPageInsights>>;
type Row = PageList["pages"][number];
type ScoreRow = Awaited<ReturnType<typeof listPageScores>>["pages"][number];

const SORTS = {
  url: "Address (A to Z)",
  clicks: "Clicks, most first",
  impressions: "Impressions, most first",
  engagement: "Time on page, longest first",
  edited: "Edited most recently",
  words: "Words, most first",
  score: "Page score, lowest first",
} as const;
type SortKey = keyof typeof SORTS;

const SORT_KEYS = [
  "url",
  "clicks",
  "impressions",
  "engagement",
  "edited",
  "words",
  "score",
] as const;

function sortKey(value: string): SortKey {
  return SORT_KEYS.find((key) => key === value) ?? "url";
}

const compare: Record<Exclude<SortKey, "score">, (a: Row, b: Row) => number> = {
  url: (a, b) => a.url.localeCompare(b.url),
  clicks: (a, b) => (b.gsc?.clicks ?? -1) - (a.gsc?.clicks ?? -1),
  impressions: (a, b) =>
    (b.gsc?.impressions ?? -1) - (a.gsc?.impressions ?? -1),
  engagement: (a, b) =>
    (b.ga?.avgEngagementSeconds ?? -1) - (a.ga?.avgEngagementSeconds ?? -1),
  edited: (a, b) => b.modifiedAt.localeCompare(a.modifiedAt),
  words: (a, b) => b.wordCount - a.wordCount,
};

/** Every page of the site in one table: its tags, what Search Console and GA4
 *  say about it, and a way into the full record for one page. */
export function PagesPage({ projectId }: { projectId: string }) {
  const query = useQuery(pageListQuery(projectId));
  const [search, setSearch] = useState("");
  const [flag, setFlag] = useState("all");
  const [sort, setSort] = useState<SortKey>("url");
  const [selected, setSelected] = useState<string | null>(null);
  const scoreQuery = useQuery(pageScoresQuery(projectId));
  // Scores are saved under the page's address as WordPress lists it.
  const scores = useMemo(
    () => new Map((scoreQuery.data?.pages ?? []).map((p) => [p.url, p])),
    [scoreQuery.data],
  );

  const visible = useMemo(() => {
    const pages = query.data?.pages ?? [];
    const needle = search.trim().toLowerCase();
    const matching = pages.filter(
      (page) =>
        (flag === "all" ||
          (flag === "any"
            ? page.flags.length > 0
            : page.flags.some((f) => f === flag))) &&
        (needle === "" ||
          `${page.url} ${page.title} ${page.metaTitle ?? ""} ${page.metaDescription ?? ""}`
            .toLowerCase()
            .includes(needle)),
    );
    matching.sort(
      sort === "score"
        ? (a, b) =>
            (scores.get(a.url)?.score ?? 101) -
            (scores.get(b.url)?.score ?? 101)
        : compare[sort],
    );
    return matching;
  }, [query.data, search, flag, sort, scores]);

  if (selected !== null) {
    return (
      <PageDetail
        key={selected}
        projectId={projectId}
        url={selected}
        onBack={() => setSelected(null)}
      />
    );
  }

  const exportPages = (format: "csv" | "excel" | "sheets") =>
    exportRows({
      format,
      feature: "pages",
      filename: "pages",
      headers: [
        "URL",
        "Title",
        "SEO title",
        "Meta description",
        "Canonical",
        "Robots",
        "Words",
        "Clicks (28d)",
        "Impressions (28d)",
        "Avg position (28d)",
        "Views (28d)",
        "Avg time on page (s)",
        "Key events",
        "AI assistant visits",
        "Sent to IndexNow",
        "Last edited",
        "Checks",
      ],
      rows: visible.map((page) => [
        page.url,
        page.title,
        page.metaTitle ?? "",
        page.metaDescription ?? "",
        page.details?.canonical ?? "",
        page.details?.robots ?? "",
        page.wordCount,
        page.gsc?.clicks ?? "",
        page.gsc?.impressions ?? "",
        page.gsc?.position?.toFixed(1) ?? "",
        page.ga?.views ?? "",
        page.ga?.avgEngagementSeconds?.toFixed(0) ?? "",
        page.ga?.keyEvents ?? "",
        page.aiReferrals?.sessions ?? "",
        page.indexnowSentAt?.slice(0, 10) ?? "",
        page.modifiedAt.slice(0, 10),
        page.flags
          .filter(isFlagKey)
          .map((f) => FLAG_LABELS[f])
          .join("; "),
      ]),
    });

  return (
    <PageFrame
      head={
        <PageHead
          title="Pages"
          description="Every page on the site with its tags, search results, time on page and change history."
        />
      }
    >
      <div className="grid gap-4">
        {query.isError ? (
          <Panel>
            <SectionMessage
              icon={WarningIcon}
              tone="warn"
              title="Pages couldn't load"
            >
              {getStandardErrorMessage(query.error)}
            </SectionMessage>
          </Panel>
        ) : null}
        {query.data && query.data.pages.length === 0 ? (
          <Panel>
            <SectionMessage icon={FilesIcon} size="page" title="No pages yet">
              Connect the WordPress site under SEO Lab. The pages appear here
              once it has been read.
            </SectionMessage>
          </Panel>
        ) : null}
        {query.data && query.data.pages.length > 0 ? (
          <>
            <SourceNotes sources={query.data.sources} />
            <PageScoreSummary projectId={projectId} />
            <Panel labelledBy="pages-table">
              <PanelHead
                id="pages-table"
                title="All pages"
                count={visible.length}
                actions={
                  <ExportMenu
                    label={`Export ${visible.length} pages`}
                    onExport={exportPages}
                  />
                }
              />
              <div className="grid gap-3 sm:grid-cols-[1fr_220px_220px]">
                <input
                  className="o-input"
                  type="search"
                  placeholder="Search address, title or meta"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  aria-label="Search pages"
                />
                <select
                  className="o-input"
                  value={flag}
                  onChange={(e) => setFlag(e.target.value)}
                  aria-label="Show"
                >
                  <option value="all">All pages</option>
                  <option value="any">Pages with a check</option>
                  {Object.entries(FLAG_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
                <select
                  className="o-input"
                  value={sort}
                  onChange={(e) => setSort(sortKey(e.target.value))}
                  aria-label="Sort by"
                >
                  {Object.entries(SORTS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[1040px] text-[13px]">
                  <thead className="text-left text-[12px] text-[var(--o-ink-2)]">
                    <tr>
                      <th className="py-2 pr-3 font-medium">Page</th>
                      <th className="py-2 pr-3 font-medium">
                        SEO title and description
                      </th>
                      <th className="py-2 pr-3 text-right font-medium">
                        Words
                      </th>
                      <th className="py-2 pr-3 text-right font-medium">
                        Clicks
                      </th>
                      <th className="py-2 pr-3 text-right font-medium">
                        Impr.
                      </th>
                      <th className="py-2 pr-3 text-right font-medium">Pos.</th>
                      <th className="py-2 pr-3 text-right font-medium">
                        Time on page
                      </th>
                      <th className="py-2 pr-3 text-right font-medium">
                        AI visits
                      </th>
                      <th className="py-2 pr-3 font-medium">Score</th>
                      <th className="py-2 font-medium">Checks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((page) => (
                      <tr
                        key={page.url}
                        className="cursor-pointer align-top hover:bg-[var(--o-hover)]"
                        onClick={() => setSelected(page.url)}
                      >
                        <td className="max-w-[260px] py-2 pr-3">
                          <button
                            type="button"
                            className="text-left font-medium"
                            onClick={() => setSelected(page.url)}
                          >
                            {page.title}
                          </button>
                          <div className="break-all text-[12px] text-[var(--o-ink-3)]">
                            {pathOf(page.url)}
                          </div>
                        </td>
                        <td className="max-w-[340px] py-2 pr-3 text-[var(--o-ink-2)]">
                          <div className="line-clamp-1">
                            {page.metaTitle ?? "-"}
                          </div>
                          <div className="line-clamp-2 text-[12px] text-[var(--o-ink-3)]">
                            {page.metaDescription ?? "No meta description"}
                          </div>
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums">
                          {fmtInt(page.wordCount)}
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums">
                          {fmtInt(page.gsc?.clicks)}
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums">
                          {fmtInt(page.gsc?.impressions)}
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums">
                          {page.gsc?.position?.toFixed(1) ?? "–"}
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums">
                          {formatSeconds(page.ga?.avgEngagementSeconds)}
                        </td>
                        <td
                          className="py-2 pr-3 text-right tabular-nums"
                          title={page.aiReferrals?.bySource
                            .map((s) => `${s.source}: ${s.sessions}`)
                            .join(", ")}
                        >
                          {fmtInt(page.aiReferrals?.sessions)}
                        </td>
                        <td className="py-2 pr-3 tabular-nums">
                          <ScoreCell row={scores.get(page.url)} />
                        </td>
                        <td className="py-2 text-[12px] text-[var(--o-ink-2)]">
                          {page.flags.length === 0
                            ? "-"
                            : page.flags
                                .filter(isFlagKey)
                                .map((f) => FLAG_LABELS[f])
                                .join(", ")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          </>
        ) : null}
      </div>
    </PageFrame>
  );
}

function ScoreCell({ row }: { row: ScoreRow | undefined }) {
  if (!row) return <span className="text-[var(--o-ink-3)]">-</span>;
  return (
    <span title={row.weakest ? `Costs it the most: ${row.weakest.label}` : ""}>
      <span className={scoreTextClass(row.score)}>{row.score}</span>
      {row.change !== null && row.change !== 0 ? (
        <span className="ml-1 text-[12px] text-[var(--o-ink-2)]">
          {row.change > 0 ? "+" : ""}
          {row.change}
        </span>
      ) : null}
    </span>
  );
}

function SourceNotes({ sources }: { sources: PageList["sources"] }) {
  const notes = [
    [
      "Search Console",
      "clicks, impressions and position",
      sources.searchConsole,
    ],
    ["Google Analytics", "time on page", sources.analytics],
    ["Google Analytics (AI visits)", "AI visits", sources.aiReferrals],
  ] as const;
  // An unconnected GA4 is already said once, by the line above.
  const missing = notes.filter(
    ([name, , status]) =>
      status.state === "error" ||
      (status.state === "not_connected" && !name.includes("AI visits")),
  );
  if (missing.length === 0) return null;
  return (
    <Panel>
      {missing.map(([name, what, status]) => (
        <SectionMessage
          key={name}
          icon={WarningIcon}
          tone="warn"
          title={`${name} ${status.state === "not_connected" ? "isn't connected" : "couldn't be read"}`}
        >
          {status.state === "error"
            ? status.message
            : `The ${what} columns stay empty until it is connected in Settings, then Integrations.`}
        </SectionMessage>
      ))}
    </Panel>
  );
}
