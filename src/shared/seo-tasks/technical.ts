import { getIssueDescriptor } from "@/shared/audit-issues";
import { pageKey } from "@/shared/page-key";
import { pathOf, scoreFor, viewsOf, type TaskContext } from "./context";
import type { TaskCategory, TaskDraft } from "./types";

const SEVERITY_BASE = { critical: 82, warning: 58, info: 28 } as const;
const MAX_LISTED = 10;

// Where each audit finding belongs. Findings that WordPress's own page read
// already covers are skipped when it's connected, since that read is fresher.
const AUDIT_HOME: Record<string, { category: TaskCategory; covered: boolean }> =
  {
    "server-error": { category: "technical", covered: false },
    "broken-internal-link": { category: "technical", covered: false },
    "broken-page": { category: "technical", covered: false },
    "redirect-chain": { category: "technical", covered: false },
    "redirect-loop": { category: "technical", covered: false },
    "canonical-conflict": { category: "technical", covered: false },
    "noindex-page": { category: "technical", covered: false },
    "slow-response": { category: "technical", covered: false },
    "duplicate-content": { category: "technical", covered: false },
    "javascript-rendering-suspected": { category: "technical", covered: false },
    "blocked-page": { category: "technical", covered: false },
    "rate-limited-page": { category: "technical", covered: false },
    "deep-page": { category: "technical", covered: false },
    "missing-title": { category: "onpage", covered: true },
    "duplicate-title": { category: "onpage", covered: true },
    "duplicate-meta-description": { category: "onpage", covered: true },
    "missing-meta-description": { category: "onpage", covered: true },
    "missing-h1": { category: "onpage", covered: true },
    "multiple-h1": { category: "onpage", covered: true },
    "images-missing-alt": { category: "onpage", covered: true },
    "title-too-long": { category: "onpage", covered: true },
    "title-too-short": { category: "onpage", covered: true },
    "meta-description-too-long": { category: "onpage", covered: true },
    "meta-description-too-short": { category: "onpage", covered: true },
    "heading-order-skip": { category: "onpage", covered: true },
    "orphan-page": { category: "links", covered: true },
    "no-outgoing-links": { category: "links", covered: true },
    "thin-content": { category: "content", covered: true },
  };

function auditTasks(ctx: TaskContext): TaskDraft[] {
  const audit = ctx.audit;
  if (!audit) return [];
  const byType = new Map<string, typeof audit.issues>();
  for (const issue of audit.issues) {
    byType.set(issue.type, [...(byType.get(issue.type) ?? []), issue]);
  }
  const out: TaskDraft[] = [];
  for (const [type, issues] of byType) {
    const home = AUDIT_HOME[type];
    const descriptor = getIssueDescriptor(type);
    if (!home || !descriptor || (home.covered && ctx.site)) continue;
    const urls = [...new Set(issues.map((i) => i.url))];
    const busiest = Math.max(0, ...urls.map((u) => viewsOf(ctx, u)));
    const base =
      SEVERITY_BASE[descriptor.severity] +
      Math.min(10, Math.log2(urls.length + 1) * 2);
    out.push({
      key: `${home.category}:audit:${type}`,
      category: home.category,
      type: `audit_${type}`,
      source: "audit",
      title: `${descriptor.title}: ${urls.length} ${urls.length === 1 ? "page" : "pages"}`,
      detail: descriptor.explanation,
      steps: [
        descriptor.howToFix,
        ...urls.slice(0, MAX_LISTED).map((u) => `Affected: ${u}`),
        ...(urls.length > MAX_LISTED
          ? [`And ${urls.length - MAX_LISTED} more in the audit.`]
          : []),
        "Run the site audit again afterwards. The task closes itself when the issue is gone.",
      ],
      evidence: [
        `Found in the audit finished ${audit.completedAt?.slice(0, 10) ?? "recently"}.`,
      ],
      expect:
        "Fewer errors for crawlers to trip on. Check the next audit, and the page's views if it had traffic.",
      url: urls.length === 1 ? urls[0] : null,
      query: null,
      priority: Math.min(
        100,
        Math.round(
          base * 0.8 +
            (busiest > 0
              ? 0.25 * Math.min(100, Math.log10(1 + busiest) * 25)
              : 0),
        ),
      ),
      estClicks: null,
    });
  }
  return out;
}

function speedTasks(ctx: TaskContext): TaskDraft[] {
  const audit = ctx.audit;
  if (!audit) return [];
  const slow = audit.speed.filter(
    (s) =>
      s.strategy === "mobile" &&
      ((s.performance ?? 100) < 50 ||
        (s.lcpMs ?? 0) > 4000 ||
        (s.cls ?? 0) > 0.25 ||
        (s.inpMs ?? 0) > 500),
  );
  const ranked = slow.map((s) => ({ s, p: scoreFor(ctx, 60, s.url) }));
  ranked.sort((a, b) => b.p - a.p);
  return ranked.map(({ s, p }) => {
    const steps: string[] = [];
    const evidence: string[] = [];
    if ((s.lcpMs ?? 0) > 4000) {
      steps.push(
        "Largest content is slow (over 4 s): compress and resize the main image, serve it as WebP, and don't lazy-load it.",
      );
      evidence.push(
        `Largest content paints at ${((s.lcpMs ?? 0) / 1000).toFixed(1)} s.`,
      );
    }
    if ((s.cls ?? 0) > 0.25) {
      steps.push(
        "The layout jumps while loading: give images, embeds and ads fixed width and height.",
      );
      evidence.push(`Layout shift ${(s.cls ?? 0).toFixed(2)}.`);
    }
    if ((s.inpMs ?? 0) > 500) {
      steps.push(
        "Taps feel slow: remove or delay heavy scripts such as chat widgets, sliders and tag managers.",
      );
      evidence.push(`Interaction delay ${Math.round(s.inpMs ?? 0)} ms.`);
    }
    if (steps.length === 0) {
      steps.push(
        "Overall speed score is low: remove unused plugins and scripts, enable caching and compress images.",
      );
    }
    if (s.performance !== null)
      evidence.push(`Mobile speed score ${s.performance} out of 100.`);
    return {
      key: `technical:speed:${pageKey(s.url) ?? s.url}`,
      category: "technical" as const,
      type: "speed",
      source: "audit" as const,
      title: `Speed up ${pathOf(s.url)} on mobile`,
      detail:
        "Google measures real-user speed and uses it as a ranking signal, but relevance still comes first. Fix pages that are clearly slow and get traffic.",
      steps: [...steps, "Run the audit again to confirm."],
      evidence,
      expect:
        "Better Core Web Vitals on this page. Re-run the audit and compare the scores.",
      url: s.url,
      query: null,
      priority: p,
      estClicks: null,
    };
  });
}

function siteTasks(ctx: TaskContext): TaskDraft[] {
  const site = ctx.site;
  if (!site) return [];
  const out: TaskDraft[] = [];
  const level = site.site;
  const push = (
    t: Omit<
      TaskDraft,
      "category" | "source" | "query" | "estClicks" | "url"
    > & { url?: string | null },
  ) =>
    out.push({
      category: "technical",
      source: "site",
      query: null,
      estClicks: null,
      url: null,
      ...t,
    });

  for (const c of level.crawlers) {
    if (c.use !== "search" || c.access === "allowed") continue;
    push({
      key: `technical:robots:${c.agent}`,
      type: "robots_blocks_crawler",
      title: `robots.txt ${c.access === "blocked" ? "blocks" : "partly blocks"} ${c.agent}`,
      detail: `${c.owner}'s ${c.agent} decides whether the site can appear in its search answers. ${c.access === "blocked" ? "It's blocked entirely." : "Some sections are blocked."}`,
      steps: [
        `Open the site's robots.txt and find the group for ${c.agent} (or the "*" group if it has no own group).`,
        "Remove the Disallow lines that hide pages you want found, then save.",
        "Open yoursite/robots.txt in a browser to confirm.",
      ],
      evidence: [`Access: ${c.access}.`],
      expect:
        "The site becomes eligible to be cited by that engine. Track mentions in AI visibility.",
      priority: c.access === "blocked" ? 80 : 45,
    });
  }
  if (!level.sitemapReachable) {
    push({
      key: "technical:sitemap",
      type: "sitemap_missing",
      title: "No XML sitemap found",
      detail:
        "A sitemap lists the pages you want crawled and helps new pages get found quickly.",
      steps: [
        "Turn on the sitemap in the SEO plugin (Yoast: SEO, then Settings, then Site features, then XML sitemaps).",
        "Open /sitemap_index.xml to confirm it loads.",
        "Submit it in Search Console under Sitemaps.",
      ],
      evidence: ["/sitemap_index.xml and /sitemap.xml didn't load."],
      expect: "More of the site's pages show as discovered in Search Console.",
      priority: 70,
    });
  } else if (level.sitemaps.length === 0) {
    push({
      key: "technical:sitemap_declared",
      type: "sitemap_not_declared",
      title: "robots.txt doesn't point to the sitemap",
      detail:
        "Adding the sitemap address to robots.txt lets every crawler find it without being told.",
      steps: [
        "Add a line 'Sitemap: https://yoursite/sitemap_index.xml' to robots.txt.",
      ],
      evidence: ["No Sitemap line in robots.txt."],
      expect: "Small. It removes a way crawlers could miss the sitemap.",
      priority: 22,
    });
  }
  if (level.indexnow !== "found") {
    push({
      key: "technical:indexnow",
      type: "indexnow",
      title:
        level.indexnow === "not_set_up"
          ? "Set up IndexNow"
          : "IndexNow key file isn't reachable",
      detail:
        "IndexNow tells Bing and other engines about new and changed pages straight away. Google doesn't use it.",
      steps: [
        "Upload the key file to the site's root so yoursite/<key>.txt shows exactly the key.",
        "Then ping changed pages from the Pages view.",
      ],
      evidence: [`State: ${level.indexnow}.`],
      expect:
        "New and edited pages are picked up faster by Bing and engines that rely on it, which also feeds some AI answers.",
      priority: level.indexnow === "not_set_up" ? 24 : 40,
    });
  }
  const noindex = site.pages.filter((p) => p.robots?.includes("noindex"));
  if (noindex.length > 0) {
    push({
      key: "technical:noindex",
      type: "noindex_pages",
      title: `${noindex.length} ${noindex.length === 1 ? "page is" : "pages are"} set to noindex`,
      detail:
        "A noindex page is kept out of search results. That's right for thank-you and admin pages and costly for anything you want found.",
      steps: [
        "Check each page below. If it should rank, remove the noindex setting in the SEO plugin.",
        ...noindex
          .slice(0, MAX_LISTED)
          .map((p) => `${pathOf(p.url)} (${p.words} words)`),
      ],
      evidence: [`${noindex.length} pages.`],
      expect:
        "Pages you reinstate should start appearing in Search Console within a few weeks.",
      priority: 60,
    });
  }
  const moved = site.pages.filter(
    (p) => p.canonical && pageKey(p.canonical) !== pageKey(p.url),
  );
  if (moved.length > 0) {
    push({
      key: "technical:canonical",
      type: "canonical_elsewhere",
      title: `${moved.length} ${moved.length === 1 ? "page names" : "pages name"} another page as the original`,
      detail:
        "A canonical pointing elsewhere asks Google to index that other address instead. It's fine for true duplicates and a silent ranking killer when it's a mistake.",
      steps: [
        "Check each page below and confirm the canonical is meant.",
        ...moved
          .slice(0, MAX_LISTED)
          .map((p) => `${pathOf(p.url)} points to ${p.canonical}`),
      ],
      evidence: [`${moved.length} pages.`],
      expect: "Corrected pages become eligible to rank themselves.",
      priority: 50,
    });
  }
  const home = site.pages.find((p) => p.role === "home");
  const orgTypes = [
    "Organization",
    "LocalBusiness",
    "WebSite",
    "Corporation",
    "EducationalOrganization",
    "Hospital",
    "Store",
  ];
  if (home && !home.schemaTypes.some((t) => orgTypes.includes(t))) {
    push({
      key: "technical:schema_home",
      type: "schema_home",
      title: "Home page has no organisation markup",
      detail:
        "Organisation or local business markup states the business name, logo, address and profiles in a form engines read directly. It helps them connect your site with your brand.",
      steps: [
        "Add Organization (or LocalBusiness for a place people visit) schema on the home page, with name, logo, address, phone and links to your social profiles.",
        "Test it in Google's Rich Results Test.",
      ],
      evidence: [
        "No Organization, LocalBusiness or WebSite markup found on the home page.",
      ],
      expect:
        "Not a ranking boost on its own. It improves how the brand is understood, which helps knowledge panels and AI answers.",
      url: home.url,
      priority: 38,
    });
  }
  return out;
}

export function technicalTasks(ctx: TaskContext): TaskDraft[] {
  return [...siteTasks(ctx), ...auditTasks(ctx), ...speedTasks(ctx)];
}
