/** Better Auth provider ID for the dedicated Merchant Center grant. */
export const GMC_OAUTH_PROVIDER_ID = "google-merchant-center";

/** Read and manage products and reports in Merchant Center. */
export const GMC_DATA_SCOPE = "https://www.googleapis.com/auth/content";

export const GMC_OAUTH_SCOPES = [
  "openid",
  "email",
  "profile",
  GMC_DATA_SCOPE,
] as const;

/** Merchant Center account numbers are plain digits. */
export const MERCHANT_ID_PATTERN = /^\d{4,15}$/;

/** How many months of clicks and impressions are read each time. */
export const GMC_PERFORMANCE_MONTHS = 4;
