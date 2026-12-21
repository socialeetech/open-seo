import {
  GMC_DATA_SCOPE,
  GMC_OAUTH_PROVIDER_ID,
  GMC_OAUTH_SCOPES,
} from "@/shared/gmc";
import type { GoogleOAuthIntegration } from "./googleOAuth";

export const GMC_INTEGRATION: GoogleOAuthIntegration = {
  provider: "gmc",
  providerId: GMC_OAUTH_PROVIDER_ID,
  displayName: "Google Merchant Center",
  callbackPath: "/api/gmc/oauth/callback",
  scopes: GMC_OAUTH_SCOPES,
  requiredScope: GMC_DATA_SCOPE,
};
