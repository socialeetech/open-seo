/** The Microsoft app OpenSEO signs in with. A public ID, not a secret. */
export const BMC_DEFAULT_CLIENT_ID = "2364aee5-4e2c-4351-aa54-20ecc127962c";

export const BMC_CALLBACK_PATH = "/api/bmc/oauth/callback";

/** What Microsoft Advertising asks for, plus a refresh token. */
export const BMC_SCOPE =
  "https://ads.microsoft.com/msads.manage offline_access";

export const BMC_API_BASE = "https://content.api.ads.microsoft.com/v9.1/bmc";

export type BmcAddress = {
  storeId: string;
  customerId: string | null;
  accountId: string | null;
};

/**
 * Reads the store from what the person pastes: the Merchant Center page
 * address (it carries storeId, cid and aid) or just the store number.
 */
export function parseBmcAddress(text: string): BmcAddress | null {
  const clean = text.trim();
  if (/^\d{4,15}$/.test(clean)) {
    return { storeId: clean, customerId: null, accountId: null };
  }
  try {
    const params = new URL(clean).searchParams;
    const storeId = params.get("storeId") ?? "";
    if (!/^\d{4,15}$/.test(storeId)) return null;
    const pick = (name: string) => {
      const value = params.get(name) ?? "";
      return /^\d{4,15}$/.test(value) ? value : null;
    };
    return { storeId, customerId: pick("cid"), accountId: pick("aid") };
  } catch {
    return null;
  }
}
