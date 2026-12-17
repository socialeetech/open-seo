import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { GaugeIcon, WarningIcon } from "@phosphor-icons/react";
import {
  PageFrame,
  PageHead,
  Panel,
  SectionMessage,
} from "@/client/components/optic";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import {
  overallRating,
  rateCls,
  rateInp,
  rateLcp,
  rateScore,
  type Rating,
} from "@/shared/pagespeed/rate";
import {
  checkPageSpeed,
  getPageSpeedOverview,
} from "@/serverFunctions/pagespeed";
import { pathOf } from "./pageLabels";

const RATING_CLASS: Record<Rating, string> = {
  good: "font-medium text-[#15803d]",
  needs_work: "font-medium text-[#b45309]",
  poor: "font-medium text-[#dc2626]",
};
const RATING_LABEL: Record<Rating, string> = {
  good: "Good",
  needs_work: "Needs work",
  poor: "Poor",
};

function Value({
  text,
  rating,
}: {
  text: string | null;
  rating: Rating | null;
}) {
  if (text === null) return <span className="text-[var(--o-ink-3)]">-</span>;
  return <span className={rating ? RATING_CLASS[rating] : ""}>{text}</span>;
}

const seconds = (ms: number | null) =>
  ms === null ? null : `${(ms / 1000).toFixed(1)} s`;

/** How fast the site's pages load on a phone, from Google's own test. */
export function PageSpeedPage({ projectId }: { projectId: string }) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ["pageSpeed", projectId],
    queryFn: () => getPageSpeedOverview({ data: { projectId } }),
    retry: false,
  });
  const check = useMutation({
    mutationFn: () => checkPageSpeed({ data: { projectId } }),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: ["pageSpeed", projectId] }),
  });
  const pages = query.data?.pages ?? [];
  const poor = pages.filter(
    (p) => overallRating({ ...p, score: p.score }) === "poor",
  ).length;

  return (
    <PageFrame
      head={
        <PageHead
          title="Page speed"
          description="Google's PageSpeed test on a phone, for the homepage and key pages."
        />
      }
    >
      <div className="grid gap-4">
        {query.isError ? (
          <Panel>
            <SectionMessage
              icon={WarningIcon}
              tone="warn"
              title="Couldn't load page speed"
            >
              {getStandardErrorMessage(query.error)}
            </SectionMessage>
          </Panel>
        ) : null}
        {query.data ? (
          <Panel labelledBy="speed-list">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="o-btn o-sm o-btn-primary"
                disabled={check.isPending}
                onClick={() => check.mutate()}
              >
                {check.isPending
                  ? "Checking, about a minute..."
                  : "Check next 4 pages"}
              </button>
              <span className="o-hint">
                {pages.length} pages checked
                {pages.length > 0 ? `, ${poor} poor` : ""}.{" "}
                {query.data.keySet
                  ? ""
                  : "No PageSpeed key saved, so Google may limit checks."}
              </span>
            </div>
            {check.isError ? (
              <p className="o-hint" role="alert">
                {getStandardErrorMessage(check.error)}
              </p>
            ) : null}
            {check.data && check.data.failed > 0 ? (
              <p className="o-hint" role="alert">
                {check.data.failed} of {check.data.checked + check.data.failed}{" "}
                checks failed. {check.data.firstError}
              </p>
            ) : null}
            {pages.length === 0 ? (
              <SectionMessage
                icon={GaugeIcon}
                size="page"
                title="Nothing checked yet"
              >
                Press the button. The homepage goes first, then service pages
                and posts, oldest check first.
              </SectionMessage>
            ) : (
              <div className="overflow-x-auto">
                <table
                  className="w-full min-w-[720px] text-[13px]"
                  id="speed-list"
                >
                  <thead className="text-left text-[12px] text-[var(--o-ink-2)]">
                    <tr>
                      <th className="py-2 pr-3 font-medium">Page</th>
                      <th className="py-2 pr-3 text-right font-medium">
                        Score
                      </th>
                      <th className="py-2 pr-3 text-right font-medium">
                        Load (LCP)
                      </th>
                      <th className="py-2 pr-3 text-right font-medium">
                        Shift (CLS)
                      </th>
                      <th className="py-2 pr-3 text-right font-medium">
                        Real users
                      </th>
                      <th className="py-2 font-medium">Biggest fix</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pages.map((p) => {
                      const overall = overallRating(p);
                      const top = p.opportunities[0];
                      return (
                        <tr key={p.url} className="align-top">
                          <td className="py-1.5 pr-3 font-medium">
                            <a
                              className="underline"
                              href={p.url}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {pathOf(p.url) || "/"}
                            </a>
                          </td>
                          <td className="py-1.5 pr-3 text-right tabular-nums">
                            <Value
                              text={p.score === null ? null : String(p.score)}
                              rating={rateScore(p.score)}
                            />
                            {p.previousScore !== null &&
                            p.score !== null &&
                            p.score !== p.previousScore ? (
                              <span className="ml-1 text-[11px] text-[var(--o-ink-3)]">
                                {p.score > p.previousScore ? "+" : ""}
                                {p.score - p.previousScore}
                              </span>
                            ) : null}
                          </td>
                          <td className="py-1.5 pr-3 text-right tabular-nums">
                            <Value
                              text={seconds(p.lcpMs)}
                              rating={rateLcp(p.lcpMs)}
                            />
                          </td>
                          <td className="py-1.5 pr-3 text-right tabular-nums">
                            <Value
                              text={
                                p.clsMilli === null
                                  ? null
                                  : (p.clsMilli / 1000).toFixed(2)
                              }
                              rating={rateCls(p.clsMilli)}
                            />
                          </td>
                          <td className="py-1.5 pr-3 text-right">
                            {p.fieldLcpMs !== null ||
                            p.fieldInpMs !== null ||
                            p.fieldClsMilli !== null ? (
                              <Value
                                text={overall ? RATING_LABEL[overall] : null}
                                rating={overall}
                              />
                            ) : (
                              <span
                                className="text-[var(--o-ink-3)]"
                                title="Too little traffic for Google to publish real-user numbers."
                              >
                                no data
                              </span>
                            )}
                            {p.fieldInpMs !== null ? (
                              <span className="ml-1 text-[11px] text-[var(--o-ink-3)]">
                                INP{" "}
                                <Value
                                  text={`${p.fieldInpMs} ms`}
                                  rating={rateInp(p.fieldInpMs)}
                                />
                              </span>
                            ) : null}
                          </td>
                          <td className="py-1.5 text-[var(--o-ink-2)]">
                            {top
                              ? `${top.title} (saves ${(top.savingsMs / 1000).toFixed(1)} s)`
                              : "-"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <p className="o-hint">
              Speed is a tiebreaker, not a ranking engine: a page that answers
              the search better still wins. Fix pages marked Poor first, and
              leave Good ones alone. Real-user numbers, when Google has them,
              count for more than the lab score.
            </p>
          </Panel>
        ) : null}
      </div>
    </PageFrame>
  );
}
