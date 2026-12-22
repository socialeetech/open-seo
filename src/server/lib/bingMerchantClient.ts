import { z } from "zod";
import {
  BMC_API_BASE,
  BMC_CALLBACK_PATH,
  BMC_DEFAULT_CLIENT_ID,
  BMC_SCOPE,
} from "@/shared/bmc";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";

const tokenSchema = z.object({
  access_token: z.string().optional(),
  refresh_token: z.string().optional(),
  error_description: z.string().optional(),
});
const summarySchema = z.object({
  approved: z.number().optional(),
  pending: z.number().optional(),
  expiring: z.number().optional(),
  disapproved: z.number().optional(),
});

const AUTHORITY = "https://login.microsoftonline.com/common/oauth2/v2.0";

/** Microsoft or the Bing API said no. `status` is 0 when a setting is missing. */
export class BingApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "BingApiError";
  }
}

export type BingTokens = { accessToken: string; refreshToken: string | null };
export type BingStoreSummary = {
  approved: number;
  pending: number;
  expiring: number;
  rejected: number;
};

const clientId = async () =>
  (await getOptionalEnvValue("BING_ADS_CLIENT_ID")) ?? BMC_DEFAULT_CLIENT_ID;

async function developerToken(): Promise<string> {
  const token = (await getOptionalEnvValue("BING_ADS_DEVELOPER_TOKEN"))?.trim();
  if (!token) {
    throw new BingApiError(
      0,
      "The Bing developer token is not set on the server. Add BING_ADS_DEVELOPER_TOKEN as a secret, then try again.",
    );
  }
  return token;
}

export const redirectUri = (origin: string) => `${origin}${BMC_CALLBACK_PATH}`;

function bytesToBase64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

export function newCodeVerifier(): string {
  return bytesToBase64Url(crypto.getRandomValues(new Uint8Array(48)));
}

async function challengeOf(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier),
  );
  return bytesToBase64Url(new Uint8Array(digest));
}

export async function authorizationUrl(input: {
  origin: string;
  state: string;
  verifier: string;
}): Promise<string> {
  const params = new URLSearchParams({
    client_id: await clientId(),
    response_type: "code",
    redirect_uri: redirectUri(input.origin),
    response_mode: "query",
    scope: BMC_SCOPE,
    state: input.state,
    code_challenge: await challengeOf(input.verifier),
    code_challenge_method: "S256",
    prompt: "select_account",
  });
  return `${AUTHORITY}/authorize?${params.toString()}`;
}

async function tokenRequest(body: Record<string, string>): Promise<BingTokens> {
  const response = await fetch(`${AUTHORITY}/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: await clientId(),
      scope: BMC_SCOPE,
      ...body,
    }),
  });
  const json = tokenSchema
    .catch({})
    .parse(await response.json().catch(() => null));
  if (!response.ok || !json.access_token) {
    throw new BingApiError(
      response.status,
      json.error_description?.split("\r\n")[0] ??
        "Microsoft refused the sign-in.",
    );
  }
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token ?? null,
  };
}

export const exchangeCode = (input: {
  code: string;
  verifier: string;
  origin: string;
}) =>
  tokenRequest({
    grant_type: "authorization_code",
    code: input.code,
    code_verifier: input.verifier,
    redirect_uri: redirectUri(input.origin),
  });

export const refreshAccess = (refreshToken: string) =>
  tokenRequest({ grant_type: "refresh_token", refresh_token: refreshToken });

/** Approved, pending, expiring and rejected products in one store. */
export async function readStoreSummary(input: {
  accessToken: string;
  storeId: string;
  customerId: string | null;
  accountId: string | null;
}): Promise<BingStoreSummary> {
  const headers: Record<string, string> = {
    AuthenticationToken: input.accessToken,
    DeveloperToken: await developerToken(),
  };
  // Both or neither: Microsoft needs the pair when acting for a customer.
  if (input.customerId && input.accountId) {
    headers.CustomerId = input.customerId;
    headers.CustomerAccountId = input.accountId;
  }
  const response = await fetch(
    `${BMC_API_BASE}/stores/${encodeURIComponent(input.storeId)}/productstatusessummary`,
    { headers },
  );
  const text = await response.text();
  if (!response.ok) {
    throw new BingApiError(response.status, text.slice(0, 300));
  }
  const json = summarySchema.parse(JSON.parse(text));
  return {
    approved: json.approved ?? 0,
    pending: json.pending ?? 0,
    expiring: json.expiring ?? 0,
    rejected: json.disapproved ?? 0,
  };
}
