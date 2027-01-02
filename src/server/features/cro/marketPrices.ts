import { MerchantConnectionRepository } from "@/server/features/merchant/repositories/MerchantConnectionRepository";
import { createMerchantClient } from "@/server/lib/merchantClient";
import type { ProductRow } from "@/shared/cro/types";

/** Adds Google's market price to the products people looked at. */
export async function withMarketPrices(
  projectId: string,
  products: ProductRow[],
): Promise<ProductRow[]> {
  if (products.length === 0) return products;
  const connection =
    await MerchantConnectionRepository.getByProjectId(projectId);
  if (!connection) return products;
  const prices = await createMerchantClient({
    userId: connection.connectedByUserId,
    googleAccountId: connection.googleAccountId,
  }).getPriceBenchmarks(connection.merchantId);
  const byId = new Map(prices.map((p) => [p.offerId.toLowerCase(), p]));
  const byTitle = new Map(prices.map((p) => [p.title.toLowerCase(), p]));
  return products.map((product) => {
    const found =
      byId.get(product.id.toLowerCase()) ??
      byTitle.get(product.name.toLowerCase());
    return found
      ? {
          ...product,
          price: found.price,
          marketPrice: found.marketPrice,
          currency: found.currency,
        }
      : product;
  });
}
