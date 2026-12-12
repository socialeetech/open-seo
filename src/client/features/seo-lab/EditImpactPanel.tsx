import { useQuery } from "@tanstack/react-query";
import { WarningIcon } from "@phosphor-icons/react";
import { Panel, PanelHead, SectionMessage } from "@/client/components/optic";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { CAVEAT_LABELS, formatPoints, pathOf } from "./pageLabels";
import { editImpactQuery } from "./seoLabQueries";

/** Each WordPress edit against pages nobody touched, over the same days. It
 *  shows the gap and the reasons to doubt it; it never calls an edit a win. */
export function EditImpactPanel({ projectId }: { projectId: string }) {
  const query = useQuery(editImpactQuery(projectId));
  if (query.isPending) return null;
  if (query.isError) {
    return (
      <Panel>
        <SectionMessage
          icon={WarningIcon}
          tone="warn"
          title="Edit impact couldn't be read"
        >
          {getStandardErrorMessage(query.error)}
        </SectionMessage>
      </Panel>
    );
  }
  const { source, impacts, waiting, omitted, windowDays, minDays } = query.data;
  if (source.state !== "ok") {
    return (
      <Panel>
        <SectionMessage
          icon={WarningIcon}
          tone="warn"
          title={
            source.state === "not_connected"
              ? "Search Console isn't connected"
              : "Search Console couldn't be read"
          }
        >
          {source.state === "error"
            ? source.message
            : "Edit impact compares each edited page with untouched pages using Search Console. Connect it in Settings, then Integrations."}
        </SectionMessage>
      </Panel>
    );
  }
  return (
    <Panel labelledBy="edit-impact">
      <PanelHead id="edit-impact" title="Edit impact" count={impacts.length} />
      <p className="o-hint">
        {`Clicks, impressions and position for ${windowDays} days after each edit against the ${windowDays} before, minus the same change on pages that weren't edited. Read after at least ${minDays} days. Search Console data runs a few days behind.`}
      </p>
      {impacts.length === 0 ? (
        <p className="o-hint">
          {waiting.length > 0
            ? `${waiting.length} edited page${waiting.length === 1 ? " is" : "s are"} too recent to read yet.`
            : "No WordPress edits logged yet."}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-[13px]">
            <thead className="text-left text-[12px] text-[var(--o-ink-2)]">
              <tr>
                <th className="py-2 pr-3 font-medium">Page and edit</th>
                <th className="py-2 pr-3 text-right font-medium">Clicks</th>
                <th className="py-2 pr-3 text-right font-medium">Impr.</th>
                <th className="py-2 pr-3 text-right font-medium">
                  Position (lower is better)
                </th>
                <th className="py-2 font-medium">Read with care</th>
              </tr>
            </thead>
            <tbody>
              {impacts.map((impact) => (
                <tr key={impact.url} className="align-top">
                  <td className="max-w-[320px] py-2 pr-3">
                    <div className="break-all font-medium">
                      {pathOf(impact.url)}
                    </div>
                    <div className="text-[12px] text-[var(--o-ink-3)]">
                      {`${impact.editDate}: ${impact.summary}`}
                    </div>
                    <div className="text-[12px] text-[var(--o-ink-3)]">
                      {`${impact.postDays} days after${impact.complete ? "" : " so far"}, against ${impact.controlPages} untouched pages`}
                    </div>
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums">
                    {formatPoints(impact.clicksVsControl)}
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums">
                    {formatPoints(impact.impressionsVsControl)}
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums">
                    {impact.positionVsControl === null
                      ? "-"
                      : `${impact.positionVsControl > 0 ? "+" : ""}${impact.positionVsControl.toFixed(1)}`}
                  </td>
                  <td className="py-2 text-[12px] text-[var(--o-ink-2)]">
                    {impact.caveats.length === 0
                      ? "-"
                      : impact.caveats.map((c) => CAVEAT_LABELS[c]).join(". ")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {omitted > 0 ? (
        <p className="o-hint">
          {`${omitted} older edit${omitted === 1 ? " isn't" : "s aren't"} shown. Only the most recent edit days are read each time.`}
        </p>
      ) : null}
    </Panel>
  );
}
