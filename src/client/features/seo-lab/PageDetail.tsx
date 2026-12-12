import { useQuery } from "@tanstack/react-query";
import { WarningIcon } from "@phosphor-icons/react";
import {
  Btn,
  fmtInt,
  PageFrame,
  PageHead,
  Panel,
  PanelHead,
  SectionMessage,
} from "@/client/components/optic";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import type { getPageInsights } from "@/serverFunctions/seoLab";
import { FLAG_LABELS, formatSeconds, isFlagKey } from "./pageLabels";
import { pageDetailQuery } from "./seoLabQueries";

type Detail = Awaited<ReturnType<typeof getPageInsights>>;
type Source = Detail["keywords"]["status"];

/** Everything known about one page, in one place. */
export function PageDetail({
  projectId,
  url,
  onBack,
}: {
  projectId: string;
  url: string;
  onBack: () => void;
}) {
  const query = useQuery(pageDetailQuery(projectId, url));
  const page = query.data;
  return (
    <PageFrame
      head={
        <PageHead
          title={page?.title ?? "Page"}
          description={url}
          actions={
            <Btn variant="secondary" onClick={onBack}>
              All pages
            </Btn>
          }
        />
      }
    >
      <div className="grid gap-4">
        {query.isError ? (
          <Panel>
            <SectionMessage
              icon={WarningIcon}
              tone="warn"
              title="This page couldn't load"
            >
              {getStandardErrorMessage(query.error)}
            </SectionMessage>
          </Panel>
        ) : null}
        {page ? (
          <>
            {page.flags.length > 0 ? (
              <Panel>
                <SectionMessage
                  icon={WarningIcon}
                  tone="warn"
                  title="Worth a look"
                >
                  {page.flags
                    .filter(isFlagKey)
                    .map((flag) => FLAG_LABELS[flag])
                    .join(". ")}
                  .
                </SectionMessage>
              </Panel>
            ) : null}
            <TagsPanel page={page} />
            <KeywordsPanel page={page} />
            <AnalyticsPanel page={page} />
            <ChangesPanel page={page} />
            <OutlinePanel page={page} />
          </>
        ) : null}
      </div>
    </PageFrame>
  );
}

function Row({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-1 py-2 sm:grid-cols-[170px_1fr] sm:gap-3">
      <dt className="text-[12px] text-[var(--o-ink-2)]">{label}</dt>
      <dd className="break-words text-[13px]">{children}</dd>
    </div>
  );
}

function withLength(value: string | null) {
  return value ? `${value} (${value.length} characters)` : "Not set";
}

function TagsPanel({ page }: { page: Detail }) {
  const { details } = page;
  return (
    <Panel labelledBy="page-tags">
      <PanelHead id="page-tags" title="Tags and content" />
      <dl className="divide-y divide-[var(--o-line)]">
        <Row label="SEO title">{withLength(page.metaTitle)}</Row>
        <Row label="Meta description">{withLength(page.metaDescription)}</Row>
        <Row label="Words">{fmtInt(page.wordCount)}</Row>
        <Row label="Last edited">{page.modifiedAt.slice(0, 10)}</Row>
        {details ? (
          <>
            <Row label="Published">
              {details.publishedAt?.slice(0, 10) ?? "-"}
            </Row>
            <Row label="Canonical">{details.canonical ?? "Not set"}</Row>
            <Row label="Robots">{details.robots ?? "Not set"}</Row>
            <Row label="Social title">{details.ogTitle ?? "Not set"}</Row>
            <Row label="Social description">
              {details.ogDescription ?? "Not set"}
            </Row>
            <Row label="Social image">{details.ogImage ?? "Not set"}</Row>
            <Row label="Schema types">
              {details.schemaTypes.length > 0
                ? details.schemaTypes.join(", ")
                : "None found"}
            </Row>
            <Row label="Images">
              {`${details.imageCount}, ${details.imagesMissingAlt} without alt text`}
            </Row>
            <Row label="Links in the body">
              {`${details.internalLinks} internal, ${details.externalLinks} external`}
            </Row>
          </>
        ) : (
          <Row label="More tags">
            Not read yet. Open SEO Lab and press Check now on the WordPress
            panel.
          </Row>
        )}
      </dl>
    </Panel>
  );
}

function SourceGap({
  status,
  name,
  what,
}: {
  status: Source;
  name: string;
  what: string;
}) {
  if (status.state === "ok") return null;
  return (
    <SectionMessage
      icon={WarningIcon}
      tone="warn"
      title={`${name} ${status.state === "not_connected" ? "isn't connected" : "couldn't be read"}`}
    >
      {status.state === "error"
        ? status.message
        : `${what} appears here once it is connected in Settings, then Integrations.`}
    </SectionMessage>
  );
}

function KeywordsPanel({ page }: { page: Detail }) {
  const { rows, status } = page.keywords;
  return (
    <Panel labelledBy="page-keywords">
      <PanelHead
        id="page-keywords"
        title="Keywords this page shows up for"
        count={status.state === "ok" ? rows.length : undefined}
      />
      <SourceGap
        status={status}
        name="Search Console"
        what="The list of search terms"
      />
      {status.state === "ok" && rows.length === 0 ? (
        <p className="o-hint">
          Search Console has no searches for this page in the last 28 days.
        </p>
      ) : null}
      {rows.length > 0 ? (
        <div className="overflow-x-auto">
          <p className="o-hint">Last 28 days, from Search Console.</p>
          <table className="w-full min-w-[560px] text-[13px]">
            <thead className="text-left text-[12px] text-[var(--o-ink-2)]">
              <tr>
                <th className="py-2 pr-3 font-medium">Search term</th>
                <th className="py-2 pr-3 text-right font-medium">Clicks</th>
                <th className="py-2 pr-3 text-right font-medium">
                  Impressions
                </th>
                <th className="py-2 pr-3 text-right font-medium">CTR</th>
                <th className="py-2 text-right font-medium">Position</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.query}>
                  <td className="py-1.5 pr-3">{row.query}</td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">
                    {fmtInt(row.clicks)}
                  </td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">
                    {fmtInt(row.impressions)}
                  </td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">{`${(row.ctr * 100).toFixed(1)}%`}</td>
                  <td className="py-1.5 text-right tabular-nums">
                    {row.position?.toFixed(1) ?? "–"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </Panel>
  );
}

function AnalyticsPanel({ page }: { page: Detail }) {
  const { status, totals } = page.ga;
  return (
    <Panel labelledBy="page-ga">
      <PanelHead id="page-ga" title="Visits and time on page" />
      <SourceGap
        status={status}
        name="Google Analytics"
        what="Views and time on page"
      />
      {status.state === "ok" && totals === null ? (
        <p className="o-hint">
          GA4 has no visits to this page in its default window.
        </p>
      ) : null}
      {totals ? (
        <dl className="divide-y divide-[var(--o-line)]">
          <Row label="Views">{fmtInt(totals.views)}</Row>
          <Row label="Active users">{fmtInt(totals.activeUsers)}</Row>
          <Row label="Average time on page">
            {formatSeconds(totals.avgEngagementSeconds)}
          </Row>
          <Row label="Key events">{fmtInt(totals.keyEvents)}</Row>
        </dl>
      ) : null}
      <AiReferralRows page={page} />
    </Panel>
  );
}

/** Visits that came from AI assistants, split by which one sent them. */
function AiReferralRows({ page }: { page: Detail }) {
  const { status, totals } = page.aiReferrals;
  if (status.state !== "ok") return null;
  return (
    <>
      <p className="o-hint">
        Visits from AI assistants (ChatGPT, Perplexity, Copilot, Gemini, Claude)
        that landed on this page:
      </p>
      {totals ? (
        <dl className="divide-y divide-[var(--o-line)]">
          {totals.bySource.map((item) => (
            <Row key={item.source} label={item.source}>
              {fmtInt(item.sessions)}
            </Row>
          ))}
        </dl>
      ) : (
        <p className="o-hint">None in GA4's default window.</p>
      )}
    </>
  );
}

function ChangesPanel({ page }: { page: Detail }) {
  return (
    <Panel labelledBy="page-changes">
      <PanelHead
        id="page-changes"
        title="Change history"
        count={page.changes.length}
      />
      <p className="o-hint">
        {page.indexnowSentAt
          ? `Last sent to IndexNow on ${page.indexnowSentAt.slice(0, 10)}.`
          : "Not sent to IndexNow yet. Edited pages are sent automatically once the site hosts the key file."}
      </p>
      {page.changes.length === 0 ? (
        <p className="o-hint">
          Nothing logged for this page yet. WordPress edits are logged
          automatically after the first read.
        </p>
      ) : (
        <table className="w-full text-[13px]">
          <tbody>
            {page.changes.map((change) => (
              <tr key={change.id} className="align-top">
                <td className="py-2 pr-3 whitespace-nowrap">
                  {change.changeDate}
                </td>
                <td className="py-2 pr-3 text-[var(--o-ink-2)]">
                  {change.createdBy === "wordpress"
                    ? "WordPress"
                    : change.category}
                </td>
                <td className="py-2">{change.summary}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {page.siteWideChanges.length > 0 ? (
        <>
          <p className="o-hint">
            Recent site-wide changes that also touch this page:
          </p>
          <table className="w-full text-[13px]">
            <tbody>
              {page.siteWideChanges.map((change) => (
                <tr key={change.id} className="align-top">
                  <td className="py-1.5 pr-3 whitespace-nowrap">
                    {change.changeDate}
                  </td>
                  <td className="py-1.5">{change.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}
    </Panel>
  );
}

function OutlinePanel({ page }: { page: Detail }) {
  const headings = page.details?.headings ?? [];
  if (headings.length === 0) return null;
  return (
    <Panel labelledBy="page-outline">
      <PanelHead id="page-outline" title="Outline" count={headings.length} />
      <ul className="grid gap-1 text-[13px]">
        {headings.map((heading, index) => (
          <li
            key={`${index}-${heading.text}`}
            style={{ paddingLeft: `${(heading.level - 1) * 16}px` }}
          >
            <span className="mr-2 text-[11px] text-[var(--o-ink-3)]">{`H${heading.level}`}</span>
            {heading.text}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
