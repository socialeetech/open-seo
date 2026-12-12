import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { RobotIcon, WarningIcon } from "@phosphor-icons/react";
import {
  ExportMenu,
  PageFrame,
  PageHead,
  Panel,
  PanelHead,
  SectionMessage,
} from "@/client/components/optic";
import { exportRows } from "@/client/lib/exportRows";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import type { getAeoReadiness } from "@/serverFunctions/seoLab";
import { pathOf } from "./pageLabels";
import { aeoQuery } from "./seoLabQueries";

type Aeo = Awaited<ReturnType<typeof getAeoReadiness>>;
type Site = Aeo["site"];

const USE_LABELS = {
  search: "Search and answers",
  user: "Fetches when a person asks",
  training: "Model training",
} as const;
const ACCESS_LABELS = {
  allowed: "Allowed",
  partly: "Partly blocked",
  blocked: "Blocked",
} as const;
const EVIDENCE_LABELS = {
  documented: "In vendor guidance",
  practice: "Common practice, not confirmed by any engine",
} as const;
const INDEXNOW_TEXT: Record<Site["indexnow"], string> = {
  not_set_up: "Not set up for this project yet.",
  found: "The key file is on the site.",
  missing: "The key file isn't on the site yet, so IndexNow pings are skipped.",
  wrong: "A file is there but it doesn't contain only the key.",
  unreachable: "The site couldn't be reached to check.",
};

/** Whether the site lets AI crawlers in and whether its pages are built the
 *  way answer engines can use. Each check says how well it's backed. */
export function AeoReadinessPage({ projectId }: { projectId: string }) {
  const query = useQuery(aeoQuery(projectId));
  return (
    <PageFrame
      head={
        <PageHead
          title="AI readiness"
          description="Can ChatGPT, Claude, Perplexity and Google's AI features reach and use this site's pages?"
        />
      }
    >
      <div className="grid gap-4">
        {query.isPending ? (
          <p className="o-hint">Checking the site and every page...</p>
        ) : null}
        {query.isError ? (
          <Panel>
            <SectionMessage
              icon={WarningIcon}
              tone="warn"
              title="The check couldn't run"
            >
              {getStandardErrorMessage(query.error)}
            </SectionMessage>
          </Panel>
        ) : null}
        {query.data ? <Body data={query.data} /> : null}
      </div>
    </PageFrame>
  );
}

function Body({ data }: { data: Aeo }) {
  const [failing, setFailing] = useState("all");
  const total = data.pages.length;
  const summary = data.checkDefinitions.map((check) => ({
    ...check,
    passing: data.pages.filter((p) => p.checks[check.id]).length,
  }));
  const pages = useMemo(() => {
    const matching = data.pages.filter((p) => {
      if (failing === "all") return true;
      const check = data.checkDefinitions.find((c) => c.id === failing);
      return check ? !p.checks[check.id] : true;
    });
    matching.sort((a, b) => a.passed - b.passed);
    return matching;
  }, [data.pages, data.checkDefinitions, failing]);

  const exportPages = (format: "csv" | "excel" | "sheets") =>
    exportRows({
      format,
      feature: "ai-readiness",
      filename: "ai-readiness",
      headers: [
        "URL",
        "Title",
        ...data.checkDefinitions.map((c) => c.label),
        "Passed",
      ],
      rows: data.pages.map((p) => [
        p.url,
        p.title,
        ...data.checkDefinitions.map((c) => (p.checks[c.id] ? "yes" : "no")),
        p.passed,
      ]),
    });

  if (total === 0) {
    return (
      <Panel>
        <SectionMessage icon={RobotIcon} size="page" title="No pages yet">
          Connect the WordPress site under SEO Lab first.
        </SectionMessage>
      </Panel>
    );
  }
  return (
    <>
      <Panel labelledBy="aeo-crawlers">
        <PanelHead
          id="aeo-crawlers"
          title="Which AI crawlers robots.txt lets in"
        />
        {!data.site.robotsFound ? (
          <p className="o-hint">
            No robots.txt was found, so nothing is blocked by it.
          </p>
        ) : null}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-[13px]">
            <thead className="text-left text-[12px] text-[var(--o-ink-2)]">
              <tr>
                <th className="py-2 pr-3 font-medium">Crawler</th>
                <th className="py-2 pr-3 font-medium">What it does</th>
                <th className="py-2 pr-3 font-medium">robots.txt</th>
                <th className="py-2 font-medium">Note</th>
              </tr>
            </thead>
            <tbody>
              {data.site.crawlers.map((c) => (
                <tr key={c.agent} className="align-top">
                  <td className="py-1.5 pr-3">
                    <div className="font-medium">{c.agent}</div>
                    <div className="text-[12px] text-[var(--o-ink-3)]">
                      {c.owner}
                    </div>
                  </td>
                  <td className="py-1.5 pr-3">{USE_LABELS[c.use]}</td>
                  <td className="py-1.5 pr-3">
                    <span
                      className={
                        c.access === "blocked" && c.use !== "training"
                          ? "font-medium text-[#dc2626]"
                          : ""
                      }
                    >
                      {ACCESS_LABELS[c.access]}
                    </span>
                  </td>
                  <td className="py-1.5 text-[12px] text-[var(--o-ink-2)]">
                    {c.note}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="o-hint">
          Blocking a training crawler is a choice about your content and doesn't
          hide you from AI search. Blocking a search crawler does.
        </p>
      </Panel>

      <Panel labelledBy="aeo-site">
        <PanelHead id="aeo-site" title="Site setup" />
        <dl className="divide-y divide-[var(--o-line)] text-[13px]">
          <SetupRow label="Bots by name">
            {data.site.botProbe
              .map((p) => `${p.agent}: ${p.status ?? "no answer"}`)
              .join(", ")}
            {` (a normal visitor gets ${data.site.baselineStatus ?? "no answer"}). This only shows the bot's name isn't what blocks it. Firewalls also check where the request comes from.`}
          </SetupRow>
          <SetupRow label="Sitemap">
            {data.site.sitemaps.length > 0
              ? `Listed in robots.txt (${data.site.sitemaps.length}).`
              : data.site.sitemapReachable
                ? "Found, but robots.txt doesn't point to it."
                : "Not found at the usual addresses."}
          </SetupRow>
          <SetupRow label="IndexNow key file">
            {INDEXNOW_TEXT[data.site.indexnow]}
          </SetupRow>
          <SetupRow label="llms.txt">
            {data.site.llmsTxt
              ? "Present. Google says its AI features don't need it."
              : "Not present. Optional: Google says its AI features don't need it."}
          </SetupRow>
        </dl>
      </Panel>

      <Panel labelledBy="aeo-summary">
        <PanelHead id="aeo-summary" title="Page checks across the site" />
        <table className="w-full text-[13px]">
          <tbody>
            {summary.map((check) => (
              <tr key={check.id} className="align-top">
                <td className="py-2 pr-3">
                  <div className="font-medium">{check.label}</div>
                  <div className="text-[12px] text-[var(--o-ink-3)]">
                    {`${check.why} ${EVIDENCE_LABELS[check.evidence]}.`}
                  </div>
                </td>
                <td className="py-2 text-right tabular-nums whitespace-nowrap">
                  {`${check.passing} of ${total}`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>

      <Panel labelledBy="aeo-pages">
        <PanelHead
          id="aeo-pages"
          title="Pages"
          count={pages.length}
          actions={<ExportMenu label="Export pages" onExport={exportPages} />}
        />
        <select
          className="o-input"
          value={failing}
          onChange={(e) => setFailing(e.target.value)}
          aria-label="Show pages that fail"
        >
          <option value="all">All pages, weakest first</option>
          {data.checkDefinitions.map((c) => (
            <option key={c.id} value={c.id}>{`Fails: ${c.label}`}</option>
          ))}
        </select>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-[13px]">
            <tbody>
              {pages.map((page) => (
                <tr key={page.url} className="align-top">
                  <td className="max-w-[280px] py-2 pr-3">
                    <div className="font-medium">{page.title}</div>
                    <div className="break-all text-[12px] text-[var(--o-ink-3)]">
                      {pathOf(page.url)}
                    </div>
                  </td>
                  <td className="py-2 pr-3 whitespace-nowrap tabular-nums">
                    {`${page.passed} of ${data.checkDefinitions.length}`}
                  </td>
                  <td className="py-2 text-[12px] text-[var(--o-ink-2)]">
                    {data.checkDefinitions
                      .filter((c) => !page.checks[c.id])
                      .map((c) => c.label)
                      .join(". ")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}

function SetupRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-1 py-2 sm:grid-cols-[180px_1fr]">
      <dt className="text-[var(--o-ink-2)]">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
