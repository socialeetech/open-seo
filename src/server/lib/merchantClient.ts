import { z } from "zod";
import { getGoogleAccessToken } from "@/server/features/google/googleOAuth";
import { GMC_OAUTH_PROVIDER_ID } from "@/shared/gmc";

const BASE = "https://merchantapi.googleapis.com";
const TIMEOUT_MS = 15_000;
const PRODUCT_PAGE_SIZE = 1000;
// 10,000 products in one run is far beyond a normal store; stopping here keeps
// a huge catalogue from running a request out of time.
const MAX_PRODUCT_PAGES = 10;

export class MerchantApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "MerchantApiError";
  }
}

const errorBodySchema = z.object({
  error: z.object({ message: z.string().optional() }).optional(),
});

async function readError(response: Response): Promise<MerchantApiError> {
  let message = `Merchant Center answered ${response.status}.`;
  try {
    const parsed = errorBodySchema.safeParse(await response.json());
    const detail = parsed.success ? parsed.data.error?.message : undefined;
    if (detail) message = detail.slice(0, 400);
  } catch {
    // Keep the generic message.
  }
  return new MerchantApiError(response.status, message);
}

async function call(
  userId: string,
  googleAccountId: string,
  path: string,
  init?: { method: "POST"; body: unknown },
): Promise<unknown> {
  const token = await getGoogleAccessToken({
    userId,
    providerId: GMC_OAUTH_PROVIDER_ID,
    accountId: googleAccountId,
  });
  const response = await fetch(`${BASE}${path}`, {
    method: init?.method ?? "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init ? { "Content-Type": "application/json" } : {}),
    },
    body: init ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw await readError(response);
  return response.json();
}

const accountSchema = z.object({
  accountId: z.union([z.string(), z.number()]).optional(),
  accountName: z.string().optional(),
});

const countriesSchema = z.array(z.string()).optional();
const productSchema = z.object({
  productStatus: z
    .object({
      destinationStatuses: z
        .array(
          z.object({
            approvedCountries: countriesSchema,
            pendingCountries: countriesSchema,
            disapprovedCountries: countriesSchema,
          }),
        )
        .optional(),
      itemLevelIssues: z.array(z.object({}).passthrough()).optional(),
    })
    .optional(),
});
const productsPageSchema = z.object({
  products: z.array(productSchema).optional(),
  nextPageToken: z.string().optional(),
});

export type MerchantProductCounts = {
  total: number;
  approved: number;
  pending: number;
  disapproved: number;
  /** True when the catalogue was larger than one run reads. */
  capped: boolean;
};

const moneySchema = z.object({
  amountMicros: z.union([z.string(), z.number()]),
  currencyCode: z.string(),
});
const benchmarkSchema = z.object({
  results: z
    .array(
      z.object({
        priceCompetitivenessProductView: z
          .object({
            offerId: z.string().default(""),
            title: z.string().default(""),
            price: moneySchema.optional(),
            benchmarkPrice: moneySchema.optional(),
          })
          .optional(),
      }),
    )
    .optional(),
});

export type MerchantPriceBenchmark = {
  offerId: string;
  title: string;
  price: number;
  marketPrice: number;
  currency: string;
};

const hasAny = (list: string[] | undefined) => (list?.length ?? 0) > 0;

const numberish = z.union([z.string(), z.number()]).transform(Number);
const performanceSchema = z.object({
  results: z
    .array(
      z.object({
        productPerformanceView: z
          .object({
            date: z.object({
              year: z.number(),
              month: z.number(),
              day: z.number().optional(),
            }),
            clicks: numberish.optional(),
            impressions: numberish.optional(),
          })
          .optional(),
      }),
    )
    .optional(),
  nextPageToken: z.string().optional(),
});

export type MerchantMonthPerformance = {
  /** YYYY-MM. */
  month: string;
  clicks: number;
  impressions: number;
};

export function createMerchantClient(opts: {
  userId: string;
  googleAccountId: string;
}) {
  const get = (path: string) => call(opts.userId, opts.googleAccountId, path);
  const post = (path: string, body: unknown) =>
    call(opts.userId, opts.googleAccountId, path, { method: "POST", body });

  return {
    async getEmail(): Promise<string | null> {
      const token = await getGoogleAccessToken({
        userId: opts.userId,
        providerId: GMC_OAUTH_PROVIDER_ID,
        accountId: opts.googleAccountId,
      });
      const response = await fetch(
        "https://openidconnect.googleapis.com/v1/userinfo",
        {
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(TIMEOUT_MS),
        },
      );
      if (!response.ok) return null;
      const parsed = z
        .object({ email: z.string().optional() })
        .safeParse(await response.json());
      return parsed.success ? (parsed.data.email ?? null) : null;
    },

    async getAccount(merchantId: string) {
      const parsed = accountSchema.parse(
        await get(`/accounts/v1/accounts/${merchantId}`),
      );
      return { displayName: parsed.accountName ?? null };
    },

    /** Merchant API asks each Google Cloud project to register once per
     *  merchant account. Needs an admin of the account. */
    async registerProject(merchantId: string, developerEmail: string) {
      await post(
        `/accounts/v1/accounts/${merchantId}/developerRegistration:registerGcp`,
        { developerEmail },
      );
    },

    async getProductCounts(merchantId: string): Promise<MerchantProductCounts> {
      const counts: MerchantProductCounts = {
        total: 0,
        approved: 0,
        pending: 0,
        disapproved: 0,
        capped: false,
      };
      let pageToken: string | undefined;
      for (let page = 0; page < MAX_PRODUCT_PAGES; page++) {
        const query = new URLSearchParams({
          pageSize: String(PRODUCT_PAGE_SIZE),
        });
        if (pageToken) query.set("pageToken", pageToken);
        const body = productsPageSchema.parse(
          await get(`/products/v1/accounts/${merchantId}/products?${query}`),
        );
        for (const product of body.products ?? []) {
          counts.total += 1;
          const destinations = product.productStatus?.destinationStatuses ?? [];
          if (destinations.some((d) => hasAny(d.approvedCountries))) {
            counts.approved += 1;
          } else if (destinations.some((d) => hasAny(d.disapprovedCountries))) {
            counts.disapproved += 1;
          } else {
            counts.pending += 1;
          }
        }
        pageToken = body.nextPageToken || undefined;
        if (!pageToken) return counts;
      }
      counts.capped = true;
      return counts;
    },

    /** What other shops charge for the same products, where Google knows. */
    async getPriceBenchmarks(
      merchantId: string,
    ): Promise<MerchantPriceBenchmark[]> {
      const body = benchmarkSchema.parse(
        await post(`/reports/v1/accounts/${merchantId}/reports:search`, {
          query:
            "SELECT offer_id, title, price, benchmark_price FROM price_competitiveness_product_view",
          pageSize: 1000,
        }),
      );
      return (body.results ?? []).flatMap(
        ({ priceCompetitivenessProductView }) => {
          const view = priceCompetitivenessProductView;
          return view?.price && view.benchmarkPrice
            ? [
                {
                  offerId: view.offerId,
                  title: view.title,
                  price: Number(view.price.amountMicros) / 1e6,
                  marketPrice: Number(view.benchmarkPrice.amountMicros) / 1e6,
                  currency: view.price.currencyCode,
                },
              ]
            : [];
        },
      );
    },

    /** Clicks and impressions from Google listings, added up per month. */
    async getMonthlyPerformance(
      merchantId: string,
      startDate: string,
      endDate: string,
    ): Promise<MerchantMonthPerformance[]> {
      const byMonth = new Map<string, MerchantMonthPerformance>();
      let pageToken: string | undefined;
      for (let page = 0; page < 5; page++) {
        const body = performanceSchema.parse(
          await post(`/reports/v1/accounts/${merchantId}/reports:search`, {
            query: `SELECT date, clicks, impressions FROM product_performance_view WHERE date BETWEEN '${startDate}' AND '${endDate}'`,
            pageSize: 1000,
            ...(pageToken ? { pageToken } : {}),
          }),
        );
        for (const row of body.results ?? []) {
          const view = row.productPerformanceView;
          if (!view) continue;
          const month = `${view.date.year}-${String(view.date.month).padStart(2, "0")}`;
          const entry = byMonth.get(month) ?? {
            month,
            clicks: 0,
            impressions: 0,
          };
          entry.clicks += view.clicks ?? 0;
          entry.impressions += view.impressions ?? 0;
          byMonth.set(month, entry);
        }
        pageToken = body.nextPageToken || undefined;
        if (!pageToken) break;
      }
      return [...byMonth.values()];
    },
  };
}
