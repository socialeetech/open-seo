import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { TreeStructureIcon, WarningIcon } from "@phosphor-icons/react";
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
import {
  findLinkOpportunities,
  type LinkOpportunity,
} from "@/shared/site-map/linkOpportunities";
import { LinkMapGraph } from "./LinkMapGraph";
import {
  pathOf,
  ROLE_COLORS,
  ROLE_HELP,
  ROLE_LABELS,
  ROLE_ORDER,
  type RoleKey,
} from "./pageLabels";
import type { getLinkMap } from "@/serverFunctions/seoLab";
import { linkMapQuery } from "./seoLabQueries";

type LinkMapData = Awaited<ReturnType<typeof getLinkMap>>;

const MAX_IDEAS = 80;

/** How the pages of the site link to each other: which are hubs, which are
 *  orphans, and where a link could be added. Built from the links in each
 *  page's own content (menus and footers aren't in it). */
export function LinkMapPage({ projectId }: { projectId: string }) {
  const query = useQuery(linkMapQuery(projectId));
  const [selected, setSelected] = useState<string | null>(null);
  const data = query.data;

  const ideas = useMemo(
    () =>
      data
        ? findLinkOpportunities({
            nodes: data.nodes,
            edges: data.edges,
            pages: data.texts,
            limit: MAX_IDEAS,
          })
        : [],
    [data],
  );

  return (
    <PageFrame
      head={
        <PageHead
          title="Link map"
          description="How the site's pages link to each other: hubs, supporting pages, orphans and where a link is missing."
        />
      }
    >
      <div className="grid gap-4">
        {query.isPending ? (
          <p className="o-hint">Reading every page of the site...</p>
        ) : null}
        {query.isError ? (
          <Panel>
            <SectionMessage
              icon={WarningIcon}
              tone="warn"
              title="The link map couldn't load"
            >
              {getStandardErrorMessage(query.error)}
            </SectionMessage>
          </Panel>
        ) : null}
        {data ? (
          <MapBody
            data={data}
            ideas={ideas}
            selected={selected}
            onSelect={setSelected}
          />
        ) : null}
      </div>
    </PageFrame>
  );
}

function MapBody({
  data,
  ideas,
  selected,
  onSelect,
}: {
  data: LinkMapData;
  ideas: LinkOpportunity[];
  selected: string | null;
  onSelect: (url: string | null) => void;
}) {
  const counts = useMemo(() => {
    const tally: Record<RoleKey, number> = {
      home: 0,
      hub: 0,
      support: 0,
      orphan: 0,
      dead_end: 0,
      standalone: 0,
    };
    for (const node of data.nodes) tally[node.role] += 1;
    return tally;
  }, [data.nodes]);
  const orphans = data.nodes.filter((n) => n.role === "orphan");
  const hubs = data.nodes.filter((n) => n.role === "hub");
  const node = data.nodes.find((n) => n.url === selected) ?? null;
  const titleOf = (url: string) =>
    data.nodes.find((n) => n.url === url)?.title ?? pathOf(url);

  const exportIdeas = (format: "csv" | "excel" | "sheets") =>
    exportRows({
      format,
      feature: "link-ideas",
      filename: "internal-link-ideas",
      headers: [
        "Add a link on",
        "To page",
        "Anchor text",
        "Where it appears",
        "Why",
      ],
      rows: ideas.map((i) => [
        i.from,
        i.to,
        i.anchor,
        i.context ?? "",
        i.reason === "orphan"
          ? "Target has no links in"
          : "Target has few links in",
      ]),
    });

  if (data.nodes.length === 0) {
    return (
      <Panel>
        <SectionMessage
          icon={TreeStructureIcon}
          size="page"
          title="No pages yet"
        >
          Connect the WordPress site under SEO Lab. The map appears once its
          pages have been read.
        </SectionMessage>
      </Panel>
    );
  }
  return (
    <>
      <Panel labelledBy="map-summary">
        <PanelHead id="map-summary" title="The site at a glance" />
        <p className="text-[13px]">
          {`${fmtInt(data.nodes.length)} pages, ${fmtInt(data.edges.length)} links between them. ${counts.hub} hubs, ${counts.orphan} orphans, ${counts.dead_end} dead ends.`}
          {data.capped
            ? " The site is large: only the first pages were read."
            : ""}
        </p>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-[var(--o-ink-2)]">
          {ROLE_ORDER.map((role) => (
            <li key={role} title={ROLE_HELP[role]}>
              <span
                className="mr-1 inline-block h-2.5 w-2.5 rounded-full align-middle"
                style={{ background: ROLE_COLORS[role] }}
              />
              {`${ROLE_LABELS[role]} (${counts[role]})`}
            </li>
          ))}
        </ul>
      </Panel>

      <Panel labelledBy="map-graph">
        <PanelHead id="map-graph" title="Map" />
        <p className="o-hint">
          Bigger dots have more pages linking to them. Pages group by the first
          folder in their address. Click a dot to see its links.
        </p>
        <LinkMapGraph
          nodes={data.nodes}
          edges={data.edges}
          selected={selected}
          onSelect={onSelect}
        />
        {node ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <div className="font-medium">{node.title}</div>
              <div className="break-all text-[12px] text-[var(--o-ink-3)]">
                {pathOf(node.url)}
              </div>
              <div className="text-[12px] text-[var(--o-ink-2)]">
                {`${ROLE_LABELS[node.role]}: ${ROLE_HELP[node.role]}`}
              </div>
            </div>
            <div className="grid gap-2 text-[13px]">
              <LinkList
                heading={`Linked from (${node.inbound})`}
                urls={data.edges
                  .filter((e) => e.to === node.url)
                  .map((e) => e.from)}
                titleOf={titleOf}
              />
              <LinkList
                heading={`Links to (${node.outbound})`}
                urls={data.edges
                  .filter((e) => e.from === node.url)
                  .map((e) => e.to)}
                titleOf={titleOf}
              />
            </div>
          </div>
        ) : null}
      </Panel>

      <Panel labelledBy="map-ideas">
        <PanelHead
          id="map-ideas"
          title="Links to add"
          count={ideas.length}
          actions={<ExportMenu label="Export ideas" onExport={exportIdeas} />}
        />
        <p className="o-hint">
          Pages that already say another page's name in a sentence but don't
          link to it. Strongest source pages first. Read the sentence before
          adding a link: a match on words isn't always the same topic.
        </p>
        {ideas.length === 0 ? (
          <p className="o-hint">No matches found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-[13px]">
              <thead className="text-left text-[12px] text-[var(--o-ink-2)]">
                <tr>
                  <th className="py-2 pr-3 font-medium">Add a link on</th>
                  <th className="py-2 pr-3 font-medium">To</th>
                  <th className="py-2 font-medium">
                    Where the words already appear
                  </th>
                </tr>
              </thead>
              <tbody>
                {ideas.map((idea) => (
                  <tr key={`${idea.from}>${idea.to}`} className="align-top">
                    <td className="max-w-[220px] py-2 pr-3">
                      <div className="font-medium">{idea.fromTitle}</div>
                      <div className="break-all text-[12px] text-[var(--o-ink-3)]">
                        {pathOf(idea.from)}
                      </div>
                    </td>
                    <td className="max-w-[240px] py-2 pr-3">
                      <div className="font-medium">{idea.toTitle}</div>
                      <div className="text-[12px] text-[var(--o-ink-3)]">
                        {idea.reason === "orphan"
                          ? "No links in yet"
                          : "Few links in"}
                      </div>
                    </td>
                    <td className="py-2 text-[var(--o-ink-2)]">
                      {idea.context ? `...${idea.context}...` : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel labelledBy="map-orphans">
        <PanelHead
          id="map-orphans"
          title="Orphan pages"
          count={orphans.length}
        />
        <p className="o-hint">
          No other page links to these in its content. Give each a link from a
          related hub or article.
        </p>
        <ul className="grid gap-1 text-[13px] sm:grid-cols-2">
          {orphans.map((page) => (
            <li key={page.url}>
              <button
                type="button"
                className="text-left underline-offset-2 hover:underline"
                onClick={() => onSelect(page.url)}
              >
                {page.title}
              </button>
              <span className="ml-2 text-[12px] text-[var(--o-ink-3)]">
                {pathOf(page.url)}
              </span>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel labelledBy="map-hubs">
        <PanelHead id="map-hubs" title="Hubs" count={hubs.length} />
        <table className="w-full text-[13px]">
          <thead className="text-left text-[12px] text-[var(--o-ink-2)]">
            <tr>
              <th className="py-2 pr-3 font-medium">Hub</th>
              <th className="py-2 pr-3 font-medium">Section</th>
              <th className="py-2 pr-3 text-right font-medium">Links in</th>
              <th className="py-2 text-right font-medium">Links out</th>
            </tr>
          </thead>
          <tbody>
            {hubs.map((hub) => (
              <tr key={hub.url}>
                <td className="py-1.5 pr-3">{hub.title}</td>
                <td className="py-1.5 pr-3 text-[var(--o-ink-2)]">
                  {hub.section}
                </td>
                <td className="py-1.5 pr-3 text-right tabular-nums">
                  {hub.inbound}
                </td>
                <td className="py-1.5 text-right tabular-nums">
                  {hub.outbound}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </>
  );
}

function LinkList({
  heading,
  urls,
  titleOf,
}: {
  heading: string;
  urls: string[];
  titleOf: (url: string) => string;
}) {
  return (
    <div>
      <div className="text-[12px] font-medium text-[var(--o-ink-2)]">
        {heading}
      </div>
      <ul className="max-h-40 overflow-y-auto">
        {urls.map((url) => (
          <li key={url} className="truncate">
            {titleOf(url)}
          </li>
        ))}
      </ul>
    </div>
  );
}
