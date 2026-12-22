import { pageKey } from "@/shared/page-key";
import { pathOf, type TaskContext } from "./context";
import type { TaskDraft } from "./types";
import { supportPageTasks, faqTasks, schemaTasks } from "./playbookPages";
import { caseStudyTasks, topicDepthTasks } from "./playbookProof";
import { storeTasks } from "./playbookStore";

function gbpLandingTasks(ctx: TaskContext): TaskDraft[] {
  if (!ctx.site || ctx.gbp.length === 0) return [];
  const homeKey = pageKey(ctx.site.siteUrl);
  const out: TaskDraft[] = [];
  for (const profile of ctx.gbp) {
    const sitesKey = profile.website ? pageKey(profile.website) : null;
    if (!sitesKey || sitesKey !== homeKey) continue;
    const match = ctx.site.pages.find(
      (p) =>
        p.role !== "home" &&
        profile.places.some((place) =>
          `${p.url} ${p.title}`.toLowerCase().includes(place),
        ),
    );
    const place = profile.places[0] ?? null;
    out.push({
      key: `local:landing:${profile.name}`,
      category: "local",
      type: "gbp_landing",
      source: "gbp",
      title: match
        ? `Point "${profile.title}" at ${pathOf(match.url)} instead of the home page`
        : `Build a ${place ?? "location"} page and point "${profile.title}" at it`,
      detail:
        "The Google profile sends people to the home page. A page about this location matches the listing better and gives local searchers what they came for.",
      steps: match
        ? [
            `In the Google Business Profile, change the website link to ${match.url}.`,
            "Make sure that page has the same business name, address and phone as the profile, an embedded map, opening hours and 2 to 3 customer reviews or case studies.",
          ]
        : [
            `Create a page for ${place ?? "this location"} with the business name, address and phone exactly as on the profile, an embedded Google Map, hours, services offered there and local proof (reviews, clients).`,
            "Add LocalBusiness schema with the same details and link the page from the main menu or footer.",
            "Then change the website link on the Google profile to the new page.",
          ],
      evidence: [`The profile's website is ${profile.website}, the home page.`],
      expect:
        "Local map ranking and profile website clicks should improve. Compare the local grid score a few weeks after the change.",
      url: match?.url ?? null,
      query: null,
      priority: 66,
      estClicks: null,
    });
  }
  return out;
}

export function playbookTasks(ctx: TaskContext): TaskDraft[] {
  return [
    ...supportPageTasks(ctx),
    ...faqTasks(ctx),
    ...schemaTasks(ctx),
    ...caseStudyTasks(ctx),
    ...topicDepthTasks(ctx),
    ...gbpLandingTasks(ctx),
    ...storeTasks(ctx),
  ];
}
