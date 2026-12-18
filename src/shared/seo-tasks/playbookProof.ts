import { sort } from "remeda";
import { pageKey } from "@/shared/page-key";
import { pathOf, scoreFor, type TaskContext } from "./context";
import type { SitePage, TaskDraft } from "./types";
import { isCase, pillarsOf } from "./playbookShared";

const avg = (xs: number[]) =>
  xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;

export function caseStudyTasks(ctx: TaskContext): TaskDraft[] {
  if (!ctx.site) return [];
  const cases = ctx.site.pages.filter(isCase);
  const out: TaskDraft[] = [];
  // Where do people actually stay? If case studies hold attention, say so.
  const seconds = (p: SitePage) =>
    ctx.engagement.get(pageKey(p.url) ?? "")?.avgSeconds ?? null;
  const pillars = pillarsOf(ctx);
  const caseTimes = cases.map(seconds).filter((s): s is number => s !== null);
  const otherTimes = ctx.site.pages
    .filter((p) => !isCase(p))
    .map(seconds)
    .filter((s): s is number => s !== null);
  const caseAvg = avg(caseTimes);
  const otherAvg = avg(otherTimes);
  const holdsAttention =
    caseAvg !== null && otherAvg !== null && caseAvg > otherAvg * 1.2;
  if (cases.length < 3 || holdsAttention) {
    out.push({
      key: "content:case-studies",
      category: "content",
      type: "case_study",
      source: "site",
      title:
        cases.length === 0
          ? "Publish your first case studies"
          : `Add more case studies (you have ${cases.length})`,
      detail: holdsAttention
        ? "Visitors spend longer on your case studies than on other pages, so they are what people want to read."
        : "Buyers look for proof before they get in touch. A few real results do more than any claim on a service page.",
      steps: [
        "Pick 3 clients with a clear before-and-after number (leads, sales, cost per lead, traffic).",
        "Write each one as: the problem, what we did, the result in numbers, and a quote from the client. Keep it 600 to 900 words with one chart or screenshot.",
        ...(pillars.length > 0
          ? [
              `Link each case study from the service page it proves: ${pillars
                .slice(0, 3)
                .map((p) => pathOf(p.url))
                .join(", ")}.`,
            ]
          : []),
        "Add Article schema and a descriptive alt text on every image.",
      ],
      evidence: [
        `${cases.length} case study page${cases.length === 1 ? "" : "s"} found.`,
        ...(holdsAttention && caseAvg !== null && otherAvg !== null
          ? [
              `Average time on a case study ${Math.round(caseAvg)}s against ${Math.round(otherAvg)}s elsewhere (Analytics, 28 days).`,
            ]
          : ["Analytics engagement not available to compare."]),
      ],
      expect:
        "Case-study pages should hold readers longer and send more of them to the contact page. Check engagement time and enquiries after a month.",
      url: null,
      query: null,
      priority: holdsAttention ? 72 : 58,
      estClicks: null,
    });
  }
  // Service pages that don't link to any case study.
  const caseUrls = new Set(cases.map((c) => pageKey(c.url)));
  for (const pillar of pillars) {
    if (cases.length === 0) break;
    const linked = ctx.site.edges.some(
      (e) =>
        pageKey(e.from) === pageKey(pillar.url) && caseUrls.has(pageKey(e.to)),
    );
    if (linked) continue;
    out.push({
      key: `links:case-link:${pageKey(pillar.url) ?? pillar.url}`,
      category: "links",
      type: "case_link",
      source: "site",
      title: `Link ${pathOf(pillar.url)} to a case study`,
      detail: "This page makes claims but doesn't point to any proof.",
      steps: [
        `Add a "See the results" block on ${pathOf(pillar.url)} linking to the closest case study: ${pathOf(cases[0]?.url ?? "")}.`,
      ],
      evidence: ["No link from this page to a case study."],
      expect:
        "More visitors reach the proof, and the case study gains an internal link.",
      url: pillar.url,
      query: null,
      priority: scoreFor(ctx, 40, pillar.url),
      estClicks: null,
    });
  }
  return out;
}

const COMMON = new Set([
  "best",
  "top",
  "how",
  "what",
  "guide",
  "tips",
  "your",
  "2024",
  "2025",
  "2026",
  "with",
  "from",
  "that",
  "this",
  "ideas",
  "the",
  "and",
  "for",
  "in",
  "of",
  "to",
  "a",
  "an",
  "is",
  "are",
  "on",
  "at",
  "by",
  "vs",
  "you",
  "why",
  "can",
  "do",
  "does",
]);

function bigrams(title: string): string[] {
  const words = title
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < words.length - 1; i++) {
    const a = words[i];
    const b = words[i + 1];
    if (!a || !b || COMMON.has(a) || COMMON.has(b)) continue;
    out.push(`${a} ${b}`);
  }
  return out;
}

/** Topics several competitors write about that the site barely covers. */
export function topicDepthTasks(ctx: TaskContext): TaskDraft[] {
  if (!ctx.site || ctx.competitorTitles.length === 0) return [];
  const byTopic = new Map<string, { domains: Set<string>; titles: string[] }>();
  for (const result of ctx.competitorTitles) {
    for (const topic of new Set(bigrams(result.title))) {
      const held = byTopic.get(topic) ?? {
        domains: new Set<string>(),
        titles: [],
      };
      held.domains.add(result.domain);
      if (held.titles.length < 3) held.titles.push(result.title);
      byTopic.set(topic, held);
    }
  }
  const out: TaskDraft[] = [];
  const ours = (topic: string) =>
    ctx.site?.pages.filter((p) =>
      `${p.title} ${p.url} ${p.headings.join(" ")}`
        .toLowerCase()
        .replace(/[-_/]+/g, " ")
        .includes(topic),
    ).length ?? 0;
  const ranked = sort(
    [...byTopic].filter(([, v]) => v.domains.size >= 3),
    (a, b) => b[1].domains.size - a[1].domains.size,
  );
  for (const [topic, held] of ranked.slice(0, 12)) {
    const have = ours(topic);
    if (have > 3) continue;
    out.push({
      key: `content:topic:${topic}`,
      category: "content",
      type: "topic_depth",
      source: "web",
      title: `Build out "${topic}" (${held.domains.size} competitors cover it, you have ${have} page${have === 1 ? "" : "s"})`,
      detail:
        "Several sites that rank for your keywords publish on this topic. A cluster of pages shows search engines you cover it properly.",
      steps: [
        `Read how they cover it, for example: ${held.titles.map((t) => `"${t}"`).join("; ")}.`,
        `Plan ${Math.max(3, 6 - have)} more pages on different angles (what it is, how to do it, tools, examples, mistakes, a case study) and one main guide to link them together.`,
        "Give each page its own search to target and link them all to the main guide and to the matching service page.",
      ],
      evidence: [
        `${held.domains.size} different sites in the top 10 for your tracked keywords use "${topic}" in their titles.`,
        `${have} page${have === 1 ? "" : "s"} on your site mention${have === 1 ? "s" : ""} it in the title, address or headings.`,
      ],
      expect:
        "More of your pages should show for this topic's searches. Track them in the rank tracker once published.",
      url: null,
      query: topic,
      priority: Math.min(85, 52 + held.domains.size * 4 - have * 5),
      estClicks: null,
    });
  }
  return out;
}
