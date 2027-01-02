import { z } from "zod";
import { CroService } from "@/server/features/cro/CroService";
import { buildProjectMeta } from "@/server/mcp/context";
import { mcpResponse } from "@/server/mcp/formatters";
import { optionalMetaOutputSchema } from "@/server/mcp/output-schemas";
import { withMcpProjectAuth } from "@/server/mcp/project-auth";
import { projectIdSchema } from "@/server/mcp/schemas";
import { STAGE_LABEL, type Cause, type PageRead } from "@/shared/cro/types";
import { rivalUrlsSchema } from "@/types/schemas/cro";

const outputSchema = z.looseObject({ ...optionalMetaOutputSchema });

function causesText(causes: Cause[]): string {
  if (causes.length === 0)
    return "No cause stood out. Either the site holds up, or there are too few visits to tell.";
  return causes
    .map((c, i) =>
      [
        `${i + 1}. [${STAGE_LABEL[c.stage]}, ${c.confidence}${c.lost === null ? "" : `, about ${Math.round(c.lost)} conversions lost`}] ${c.title}`,
        `   ${c.detail}`,
        ...c.evidence.map((e) => `   - ${e}`),
        ...c.fixes.map((f) => `   Fix: ${f}`),
      ].join("\n"),
    )
    .join("\n");
}

const diagnosisInput = {
  projectId: projectIdSchema,
  page: z
    .string()
    .trim()
    .min(1)
    .max(600)
    .optional()
    .describe(
      "A page path or URL on the site, like /pricing. Leave out for the whole site, and start there.",
    ),
  adText: z
    .string()
    .trim()
    .max(1500)
    .optional()
    .describe(
      "With page: the words of an ad that leads to it, to check its promises against the page.",
    ),
  visitors: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .optional()
    .describe(
      "people (default) leaves out bot waves and staff. all keeps everything. Or one country's name, like India.",
    ),
  source: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .optional()
    .describe(
      "One source only, by a name from the result's audience.sources, like Meta ads or Google search.",
    ),
  days: z
    .union([z.literal(28), z.literal(90)])
    .optional()
    .describe("28 (default), or 90 for a site with few sales."),
} as const;

export const getConversionDiagnosisTool = {
  name: "get_conversion_diagnosis",
  config: {
    title: "Diagnose conversions",
    description:
      "Find out why visitors don't convert. For the whole site: the funnel by step and device, which pages and sources lose people, whether the page or the traffic is to blame, ad searches from the wrong audience, products priced above the market, and broken browsers. For one page: whether its searches and ads match what it says, the section where people stop, unpressed buttons, abandoned form fields, and its price and offer against saved rival pages. Bot waves and staff are left out unless visitors says otherwise. Causes are ranked by conversions lost, each with evidence and fixes. Ecommerce and lead sites are judged by their own funnel. Reads Analytics, Search Console, Microsoft Clarity and Merchant Center where connected. Uses no credits. Record what to do with add_seo_task.",
    inputSchema: diagnosisInput,
    outputSchema,
    annotations: {
      readOnlyHint: true,
      openWorldHint: true,
      destructiveHint: false,
    },
  },
  handler: withMcpProjectAuth(
    async (args: z.infer<z.ZodObject<typeof diagnosisInput>>, context) => {
      const { projectId } = args;
      const view = {
        audience: args.visitors ?? "people",
        source: args.source ?? null,
        days: args.days ?? 28,
      };
      const meta = buildProjectMeta(
        context,
        projectId,
        `/p/${projectId}/conversions`,
      );
      if (args.page) {
        const { live, ...result } = await CroService.getPage({
          projectId,
          page: args.page,
          adText: args.adText ?? null,
          view,
        });
        const notes = [
          result.problem && `Analytics wasn't read: ${result.problem.message}`,
          !live.ok && `The live page wasn't read: ${live.reason}`,
          result.rivals.length === 0 &&
            "No rival pages are saved. Add them with compare_competitor_pages.",
        ].filter(Boolean);
        return mcpResponse({
          text: [
            `${result.path} (${result.siteType})`,
            causesText(result.causes),
            ...notes,
          ].join("\n\n"),
          meta,
          structuredContent: { ...result, live },
        });
      }
      const site = await CroService.getSite(projectId, view);
      if (!site.ready)
        return mcpResponse({
          text: `Conversions can't be diagnosed yet. ${site.problem.message}`,
          meta,
          structuredContent: { ok: false, reason: site.problem.message },
        });
      const funnel = site.steps
        .map((s) => `${s.label} ${s.total} (${s.mobile} phone)`)
        .join(" > ");
      return mcpResponse({
        text: [
          `${site.siteType} site, ${site.range.start} to ${site.range.end}. Conversion: ${site.goals.join(", ") || "none set"}.`,
          `${site.audience.kept} of ${site.audience.recorded} recorded visits counted (${site.view.audience}${site.view.source ? `, ${site.view.source} only` : ""}).${site.unit.tooFew ? ` Too few conversions to compare pages by, so they are judged by ${site.unit.many}.` : ""}`,
          `Visits by step: ${funnel}`,
          `By source: ${site.sources.map((s) => `${s.source} ${s.sessions} visits, ${s.engaged} stayed, ${s.steps.join("/")} by step, ${Math.round(s.revenue)} revenue`).join("; ")}`,
          causesText(site.causes),
          site.busiest.length > 0
            ? `Next, call this again with page for the busiest ones, to check what they offer: ${site.busiest.join(", ")}`
            : "",
        ].join("\n\n"),
        meta,
        structuredContent: { ok: true, ...site },
      });
    },
  ),
};

const rivalsInput = {
  projectId: projectIdSchema,
  page: diagnosisInput.page.unwrap().describe("Our page, like /pricing."),
  competitorUrls: rivalUrlsSchema.describe(
    "Rival pages selling the same thing. Product or service pages, not home pages. Up to 5 are kept per page.",
  ),
} as const;

function offerLine(name: string, read: PageRead | null): string | null {
  if (!read) return null;
  const price =
    read.price === null
      ? `no stated price${read.pricesSeen.length > 0 ? ` (on the page: ${read.pricesSeen.join(", ")})` : ""}`
      : `${read.currency ?? ""} ${read.price}`;
  return `${name}: ${price}; ${read.reviews ?? "no"} reviews; shows ${read.signals.join(", ") || "none of the usual signals"}`;
}

export const compareCompetitorPagesTool = {
  name: "compare_competitor_pages",
  config: {
    title: "Compare competitor pages",
    description:
      "Save rival pages next to one of ours and compare the offers: price, stock, reviews, delivery, returns, payment, guarantees, proof, form length and buttons. Shows what most rivals tell buyers and we don't. Reads the pages directly, so a site that blocks tools or builds its page in the browser may not be readable. Uses no credits.",
    inputSchema: rivalsInput,
    outputSchema,
    annotations: {
      readOnlyHint: false,
      openWorldHint: true,
      destructiveHint: false,
    },
  },
  handler: withMcpProjectAuth(
    async (args: z.infer<z.ZodObject<typeof rivalsInput>>, context) => {
      const { projectId, page } = args;
      await CroService.addRivals(projectId, page, args.competitorUrls);
      const result = await CroService.getPage({
        projectId,
        page,
        adText: null,
        view: { audience: "people", source: null, days: 28 },
      });
      return mcpResponse({
        text: [
          offerLine("Ours", result.live.ok ? result.live.read : null) ??
            `Our page wasn't read${result.live.ok ? "" : `: ${result.live.reason}`}`,
          ...result.rivals.map(
            (r) =>
              offerLine(r.url, r.offer) ??
              `${r.url}: not read. ${r.error ?? ""}`,
          ),
          result.offer
            ? `Most rivals show and we don't: ${result.offer.missing.join(", ") || "nothing"}`
            : "Nothing to compare yet.",
        ].join("\n"),
        meta: buildProjectMeta(
          context,
          projectId,
          `/p/${projectId}/conversions?page=${encodeURIComponent(result.path)}`,
        ),
        structuredContent: {
          live: result.live,
          rivals: result.rivals,
          comparison: result.offer,
        },
      });
    },
  ),
};
