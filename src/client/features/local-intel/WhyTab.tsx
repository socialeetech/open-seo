import { Panel, PanelHead } from "@/client/components/optic";
import type { Factor } from "@/shared/local-intel/diagnose";
import type { LocalAnalysis } from "./useLocalIntel";
import { Change, scoreTone, VERDICT_HELP, VerdictChip } from "./parts";

const DOT = {
  good: "bg-[#15803d]",
  weak: "bg-[#dc2626]",
  unknown: "bg-[var(--o-ink-3)]",
} as const;

function FactorRow({
  name,
  help,
  factor,
}: {
  name: string;
  help: string;
  factor: Factor;
}) {
  return (
    <li className="flex gap-2 py-1.5">
      <span
        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT[factor.status]}`}
        aria-hidden
      />
      <div>
        <div className="font-medium">
          {name}{" "}
          <span className="font-normal text-[var(--o-ink-3)]">{help}</span>
        </div>
        <div className="text-[var(--o-ink-2)]">{factor.evidence}</div>
      </div>
    </li>
  );
}

/** For each keyword: which of Google's three local factors is holding it back. */
export function WhyTab({ analysis }: { analysis: LocalAnalysis }) {
  if (analysis.diagnoses.length === 0)
    return (
      <p className="o-hint">
        No finished scan yet, so there's nothing to explain.
      </p>
    );
  return (
    <div className="grid gap-4">
      <p className="o-hint">
        Google says local results depend on relevance (does the listing match
        the search), distance (how far the searcher is) and prominence (how well
        known the business is). We can't read those directly, but the map shows
        their fingerprints. Where more than one is off, the first is named,
        because there's no point building reviews for a search the listing
        doesn't match.
      </p>
      {analysis.diagnoses.map((d) => (
        <Panel key={d.keyword}>
          <PanelHead title={`"${d.keyword}"`} />
          <div className="mb-1 flex flex-wrap items-center gap-2 text-[13px]">
            <span
              className={`font-medium tabular-nums ${scoreTone(d.metrics.score)}`}
            >
              Score {d.metrics.score}
            </span>
            <Change value={d.change} />
            <VerdictChip verdict={d.verdict} />
            <span className="text-[var(--o-ink-2)]">
              {VERDICT_HELP[d.verdict]}
            </span>
          </div>
          <ul className="divide-y divide-[var(--o-line)] text-[13px]">
            <FactorRow
              name="Relevance"
              help="the listing matches the search"
              factor={d.relevance}
            />
            <FactorRow
              name="Distance"
              help="how far out it holds"
              factor={d.distance}
            />
            <FactorRow
              name="Prominence"
              help="reviews and rating"
              factor={d.prominence}
            />
          </ul>
          {d.rivals.length > 0 ? (
            <div className="mt-2 text-[12px] text-[var(--o-ink-2)]">
              <span className="font-medium">Holding the top 3: </span>
              {d.rivals
                .map(
                  (r) =>
                    `${r.title} (${r.top3} spots${r.reviews === null ? "" : `, ${r.reviews} reviews`}${r.rating === null ? "" : `, ${r.rating.toFixed(1)}`})`,
                )
                .join("; ")}
            </div>
          ) : null}
        </Panel>
      ))}
    </div>
  );
}
