/** Better Auth provider ID for the dedicated Business Profile grant. */
export const GBP_OAUTH_PROVIDER_ID = "google-business-profile";

/** Read and write access to the profile: insights, details and posts. */
export const GBP_DATA_SCOPE = "https://www.googleapis.com/auth/business.manage";

export const GBP_OAUTH_SCOPES = [
  "openid",
  "email",
  "profile",
  GBP_DATA_SCOPE,
] as const;

export const GBP_POST_MAX_CHARS = 1500;
export const GBP_DESCRIPTION_MAX_CHARS = 750;

export const GBP_CTA_TYPES = [
  "LEARN_MORE",
  "BOOK",
  "ORDER",
  "SHOP",
  "SIGN_UP",
  "CALL",
] as const;
export type GbpCtaType = (typeof GBP_CTA_TYPES)[number];
