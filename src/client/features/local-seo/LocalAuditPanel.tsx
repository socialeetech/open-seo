import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { GlobeIcon, ListChecksIcon } from "@phosphor-icons/react";
import { Panel, PanelHead, Spinner } from "@/client/components/optic";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { checkLocalWebsite, getLocalAudit } from "@/serverFunctions/local-seo";
import type { Basis, Finding } from "@/shared/local-seo-audit/analyze";

const BASIS_LABELS: Record<Basis, string> = {
  google: "Google guidance",
  practice: "Common practice",
  data: "From your results",
};
const SEVERITY_LABELS = { high: "Fix first", medium: "Next", low: "Later" };
const SEVERITY_CLASS = {
  high: "text-[#dc2626]",
  medium: "text-[#b45309]",
  low: "text-[var(--o-ink-2)]",
};

function FindingRow({ finding }: { finding: Finding }) {
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span
          className={`text-[12px] font-medium ${SEVERITY_CLASS[finding.severity]}`}
        >
          {SEVERITY_LABELS[finding.severity]}
        </span>
        <span className="text-[13px] font-medium">{finding.title}</span>
        <span className="text-[12px] text-[var(--o-ink-3)]">
          {BASIS_LABELS[finding.basis]}
        </span>
      </div>
      <p className="mt-1 text-[13px] text-[var(--o-ink-2)]">
        {finding.evidence}
      </p>
      <ul className="mt-1.5 list-disc pl-5 text-[13px]">
        {finding.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ul>
    </li>
  );
}

export function FindingList({ findings }: { findings: Finding[] }) {
  return (
    <ul className="divide-y divide-[var(--o-line)]">
      {findings.map((finding) => (
        <FindingRow key={finding.id} finding={finding} />
      ))}
    </ul>
  );
}

/** What to change, worked out from the saved results and the business's own
 *  homepage. Nothing here calls a paid API. */
export function LocalAuditPanel({
  projectId,
  trackerId,
}: {
  projectId: string;
  trackerId: string;
}) {
  const audit = useQuery({
    queryKey: ["localSeo", projectId, "audit", trackerId],
    queryFn: () => getLocalAudit({ data: { projectId, trackerId } }),
  });
  const [website, setWebsite] = useState("");
  const site = useMutation({
    mutationFn: () =>
      checkLocalWebsite({
        data: { projectId, trackerId, website: website || undefined },
      }),
  });
  const keywords = audit.data?.audit.keywords ?? [];
  const findings = audit.data?.audit.findings ?? [];

  return (
    <>
      <Panel labelledBy="local-audit-rank">
        <PanelHead
          id="local-audit-rank"
          title="What to change"
          count={findings.length || undefined}
        />
        {audit.isPending ? (
          <p className="o-hint">Reading the saved results...</p>
        ) : null}
        {audit.isError ? (
          <p className="o-hint">{getStandardErrorMessage(audit.error)}</p>
        ) : null}
        {audit.data && keywords.length === 0 ? (
          <p className="o-hint">
            Run a check first. This list is worked out from the grid results, so
            it costs nothing to refresh.
          </p>
        ) : null}
        {keywords.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-[13px]">
              <thead className="text-left text-[12px] text-[var(--o-ink-2)]">
                <tr>
                  <th className="py-2 pr-3 font-medium">Keyword</th>
                  <th className="py-2 pr-3 font-medium">Top 3 coverage</th>
                  <th className="py-2 pr-3 font-medium">Found in</th>
                  <th className="py-2 pr-3 font-medium">Center rank</th>
                  <th className="py-2 pr-3 font-medium">Your reviews</th>
                  <th className="py-2 font-medium">Strongest rival</th>
                </tr>
              </thead>
              <tbody>
                {keywords.map((k) => (
                  <tr key={k.keyword} className="align-top">
                    <td className="py-1.5 pr-3 font-medium">{k.keyword}</td>
                    <td className="py-1.5 pr-3">
                      {k.done ? `${Math.round((k.top3 / k.done) * 100)}%` : "-"}
                    </td>
                    <td className="py-1.5 pr-3">
                      {k.found} of {k.done} points
                    </td>
                    <td className="py-1.5 pr-3">{k.centerRank ?? "-"}</td>
                    <td className="py-1.5 pr-3">
                      {k.own?.reviews != null
                        ? `${k.own.reviews}${k.own.rating != null ? ` (${k.own.rating.toFixed(1)})` : ""}`
                        : "not seen"}
                    </td>
                    <td className="py-1.5">
                      {k.rivals[0] ? (
                        <>
                          {k.rivals[0].title}
                          <span className="text-[12px] text-[var(--o-ink-3)]">
                            {` top 3 at ${k.rivals[0].top3Points} of ${k.done}`}
                            {k.rivals[0].reviews != null
                              ? `, ${k.rivals[0].reviews} reviews`
                              : ""}
                          </span>
                        </>
                      ) : (
                        "-"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {keywords.length > 0 && findings.length === 0 ? (
          <p className="o-hint">
            Nothing stands out in these results. Check again after you change
            something, so the difference shows.
          </p>
        ) : null}
        {findings.length > 0 ? <FindingList findings={findings} /> : null}
        {keywords.length > 0 ? (
          <p className="o-hint">
            Your own rating and review count are only known where your listing
            appeared. "Google guidance" means Google documents the factor,
            "Common practice" means local SEOs widely use it but no search
            engine has confirmed it.
          </p>
        ) : null}
      </Panel>

      <Panel labelledBy="local-audit-site">
        <PanelHead id="local-audit-site" title="Website check" />
        <p className="o-hint">
          Reads the homepage once and compares it with this listing: structured
          data, name and address, map, phone link, and your keywords. Free.
        </p>
        <form
          className="mt-2 flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            site.mutate();
          }}
        >
          <input
            className="o-input min-w-[240px] flex-1"
            value={website}
            onChange={(event) => setWebsite(event.target.value)}
            placeholder="Website, or leave empty to use the project's domain"
            aria-label="Website to check"
          />
          <button
            type="submit"
            className="o-btn o-btn-secondary"
            disabled={site.isPending}
          >
            {site.isPending ? <Spinner size="xs" /> : <GlobeIcon aria-hidden />}
            Check website
          </button>
        </form>
        {site.isError ? (
          <p className="o-hint mt-2">{getStandardErrorMessage(site.error)}</p>
        ) : null}
        {site.data ? (
          <div className="mt-2">
            <p className="text-[13px] text-[var(--o-ink-2)]">
              <ListChecksIcon aria-hidden className="mr-1 inline" />
              Checked {site.data.website}
            </p>
            {site.data.findings.length === 0 ? (
              <p className="o-hint">
                The homepage covers everything this check looks for.
              </p>
            ) : (
              <FindingList findings={site.data.findings} />
            )}
          </div>
        ) : null}
      </Panel>
    </>
  );
}
