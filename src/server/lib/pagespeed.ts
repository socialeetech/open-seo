import { sort } from "remeda";
import { z } from "zod";
import { AppError } from "@/server/lib/errors";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import type { PageSpeedOpportunity } from "@/shared/pagespeed/rate";

// PageSpeed Insights v5. Free. Works without a key but shares a small anonymous
// quota, so a PAGESPEED_API_KEY (restricted to this one API) is used when set.

const ENDPOINT = "https://www.googleapis.com/pagespeedonline/v5/runPagespeed";

const metric = z.object({ percentile: z.number().optional() });
const responseSchema = z.object({
  lighthouseResult: z.object({
    categories: z.object({
      performance: z.object({ score: z.number().nullable().optional() }),
    }),
    audits: z.record(
      z.string(),
      z.object({
        title: z.string().optional(),
        numericValue: z.number().optional(),
        details: z
          .object({
            type: z.string().optional(),
            overallSavingsMs: z.number().optional(),
          })
          .optional(),
      }),
    ),
  }),
  loadingExperience: z
    .object({
      metrics: z
        .object({
          LARGEST_CONTENTFUL_PAINT_MS: metric.optional(),
          INTERACTION_TO_NEXT_PAINT: metric.optional(),
          CUMULATIVE_LAYOUT_SHIFT_SCORE: metric.optional(),
        })
        .optional(),
    })
    .optional(),
});

export type PageSpeedReading = {
  score: number | null;
  lcpMs: number | null;
  fcpMs: number | null;
  tbtMs: number | null;
  clsMilli: number | null;
  fieldLcpMs: number | null;
  fieldInpMs: number | null;
  fieldClsMilli: number | null;
  opportunities: PageSpeedOpportunity[];
};

function rounded(value: number | undefined): number | null {
  return value === undefined ? null : Math.round(value);
}

export function parsePageSpeed(body: unknown): PageSpeedReading {
  const parsed = responseSchema.parse(body);
  const { audits, categories } = parsed.lighthouseResult;
  const score = categories.performance.score;
  const field = parsed.loadingExperience?.metrics;
  const cls = audits["cumulative-layout-shift"]?.numericValue;
  const fieldCls = field?.CUMULATIVE_LAYOUT_SHIFT_SCORE?.percentile;
  const opportunities = Object.values(audits).flatMap((audit) =>
    audit.details?.type === "opportunity" &&
    (audit.details.overallSavingsMs ?? 0) >= 100 &&
    audit.title
      ? [
          {
            title: audit.title,
            savingsMs: Math.round(audit.details.overallSavingsMs ?? 0),
          },
        ]
      : [],
  );
  return {
    score: typeof score === "number" ? Math.round(score * 100) : null,
    lcpMs: rounded(audits["largest-contentful-paint"]?.numericValue),
    fcpMs: rounded(audits["first-contentful-paint"]?.numericValue),
    tbtMs: rounded(audits["total-blocking-time"]?.numericValue),
    clsMilli: cls === undefined ? null : Math.round(cls * 1000),
    fieldLcpMs: rounded(field?.LARGEST_CONTENTFUL_PAINT_MS?.percentile),
    fieldInpMs: rounded(field?.INTERACTION_TO_NEXT_PAINT?.percentile),
    // Google reports the real-user shift score times 100.
    fieldClsMilli: fieldCls === undefined ? null : Math.round(fieldCls * 10),
    opportunities: sort(
      opportunities,
      (a, b) => b.savingsMs - a.savingsMs,
    ).slice(0, 3),
  };
}

export async function fetchPageSpeed(
  url: string,
  strategy: "mobile" | "desktop",
): Promise<PageSpeedReading> {
  const key = (await getOptionalEnvValue("PAGESPEED_API_KEY"))?.trim();
  const query = new URL(ENDPOINT);
  query.searchParams.set("url", url);
  query.searchParams.set("strategy", strategy);
  query.searchParams.set("category", "performance");
  if (key) query.searchParams.set("key", key);
  const response = await fetch(query, { signal: AbortSignal.timeout(50_000) });
  if (response.status === 429) {
    await response.body?.cancel();
    throw new AppError(
      "RATE_LIMITED",
      key
        ? "Google's PageSpeed quota is used up for now. Try again later."
        : "Google limits PageSpeed checks without a key. Save PAGESPEED_API_KEY in GitHub secrets, or try again later.",
    );
  }
  if (!response.ok) {
    await response.body?.cancel();
    throw new AppError(
      "UPSTREAM_UNAVAILABLE",
      "PageSpeed Insights could not read that page.",
    );
  }
  return parsePageSpeed(await response.json());
}

export async function hasPageSpeedKey(): Promise<boolean> {
  return Boolean((await getOptionalEnvValue("PAGESPEED_API_KEY"))?.trim());
}
