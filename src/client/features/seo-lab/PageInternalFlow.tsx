import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Btn, fmtInt, Panel, PanelHead } from "@/client/components/optic";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { linksToPage } from "@/shared/page-deep-dive/inboundLinks";
import type { ReferrerSummary } from "@/shared/page-deep-dive/referrers";
import { pageKey } from "@/shared/page-key";
import { pct } from "./PageDeepDiveParts";
import { pathOf } from "./pageLabels";
import { linkMapQuery } from "./seoLabQueries";

export type TitleInfo = { url: string; title: string; views: number };
export type TitleMap = Map<string, TitleInfo>;

const labelOf = (titles: TitleMap, key: string) => {
  const info = titles.get(key);
  return {
    title: info?.title ?? (key.replace(/^[^/]+/, "") || "/"),
    path: info ? pathOf(info.url) : key.replace(/^[^/]+/, "") || "/",
  };
};

function PageCell({ titles, k }: { titles: TitleMap; k: string }) {
  const { title, path } = labelOf(titles, k);
  return (
    <>
      <span className="block">{title}</span>
      <span className="block text-[11px] text-[var(--o-ink-3)]">{path}</span>
    </>
  );
}

/** Which of your own pages send people to this one, which links exist but go
 *  unused, which busy pages could link and don't, and where people go next. */
export function PageInternalFlow({
  projectId,
  url,
  referrers,
  onward,
  titles,
}: {
  projectId: string;
  url: string;
  referrers: ReferrerSummary;
  onward: Array<{ key: string; views: number }>;
  titles: TitleMap;
}) {
  const [checkLinks, setCheckLinks] = useState(false);
  const links = useQuery({ ...linkMapQuery(projectId), enabled: checkLinks });
  const result = useMemo(() => {
    if (!links.data) return null;
    return linksToPage({
      nodes: links.data.nodes,
      edges: links.data.edges,
      texts: links.data.texts,
      targetUrl: url,
      views: new Map([...titles].map(([key, info]) => [key, info.views])),
    });
  }, [links.data, titles, url]);
  const linking = new Set((result?.linking ?? []).map((l) => pageKey(l.url)));
  const sent = new Map(referrers.internal.map((r) => [r.key, r.views]));
  const unused = (result?.linking ?? []).filter(
    (l) => !sent.has(pageKey(l.url) ?? ""),
  );

  return (
    <Panel labelledBy="deep-internal">
      <PanelHead
        id="deep-internal"
        title="Your own pages and this page"
        actions={
          result ? null : (
            <Btn
              variant="secondary"
              disabled={links.isFetching}
              onClick={() => setCheckLinks(true)}
            >
              {links.isFetching
                ? "Reading your site's links…"
                : "Compare with the links on my site"}
            </Btn>
          )
        }
      />
      {links.isError ? (
        <p className="o-hint">{getStandardErrorMessage(links.error)}</p>
      ) : null}
      {referrers.internal.length === 0 ? (
        <p className="o-hint">
          Analytics shows no visits that came from another page on your site.
          Nothing sends traffic here yet.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <p className="o-hint">
            Pages people were on just before opening this one, most first.
          </p>
          <table className="w-full min-w-[520px] text-[13px]">
            <thead className="text-left text-[12px] text-[var(--o-ink-2)]">
              <tr>
                <th className="py-2 pr-3 font-medium">Page</th>
                <th className="py-2 pr-3 text-right font-medium">
                  Visits sent
                </th>
                <th className="py-2 pr-3 text-right font-medium">
                  Share of arrivals
                </th>
                {result ? (
                  <th className="py-2 font-medium">Where the link is</th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {referrers.internal.map((row) => (
                <tr key={row.key} className="align-top">
                  <td className="py-1.5 pr-3">
                    <PageCell titles={titles} k={row.key} />
                  </td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">
                    {fmtInt(row.views)}
                  </td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">
                    {pct(referrers.total > 0 ? row.views / referrers.total : 0)}
                  </td>
                  {result ? (
                    <td className="py-1.5 text-[var(--o-ink-2)]">
                      {linking.has(row.key)
                        ? "In the page content"
                        : "Menu, footer or button"}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {result ? (
        <>
          {unused.length > 0 ? (
            <div className="overflow-x-auto">
              <p className="o-hint">
                These pages link here but sent nobody in this period. Move the
                link higher, or make its words clearer.
              </p>
              <table className="w-full min-w-[520px] text-[13px]">
                <tbody>
                  {unused.map((l) => (
                    <tr key={l.url} className="align-top">
                      <td className="py-1.5 pr-3">
                        <PageCell titles={titles} k={pageKey(l.url) ?? l.url} />
                      </td>
                      <td className="py-1.5 text-[var(--o-ink-2)]">
                        {`Link text: "${l.anchor}"`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {result.ideas.length > 0 ? (
            <div className="overflow-x-auto">
              <p className="o-hint">
                Busy pages that already say this page's name without linking to
                it. A link here costs nothing and sends real visitors.
              </p>
              <table className="w-full min-w-[520px] text-[13px]">
                <tbody>
                  {result.ideas.map((idea) => (
                    <tr key={idea.url} className="align-top">
                      <td className="py-1.5 pr-3">
                        <PageCell
                          titles={titles}
                          k={pageKey(idea.url) ?? idea.url}
                        />
                      </td>
                      <td className="py-1.5 text-[var(--o-ink-2)]">
                        {`…${idea.context}…`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="o-hint">
              No other page on your site names this one without linking to it.
            </p>
          )}
        </>
      ) : null}
      {onward.length > 0 ? (
        <div className="overflow-x-auto">
          <p className="o-hint">
            Where people go after this page (their next page view on your site):
          </p>
          <table className="w-full min-w-[520px] text-[13px]">
            <tbody>
              {onward.map((row) => (
                <tr key={row.key} className="align-top">
                  <td className="py-1.5 pr-3">
                    <PageCell titles={titles} k={row.key} />
                  </td>
                  <td className="py-1.5 text-right tabular-nums">
                    {fmtInt(row.views)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="o-hint">
          Nobody was recorded moving on to another page on your site. If this
          page has a call to action, check that it leads somewhere.
        </p>
      )}
    </Panel>
  );
}
