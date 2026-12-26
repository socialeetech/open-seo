import { z } from "zod";

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
// Google's token endpoint answers in well under a second; past this it is down.
export const TOKEN_TIMEOUT_MS = 10_000;

const googleTokenResponseSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().optional(),
  refresh_token: z.string().optional(),
  scope: z.string().optional(),
  id_token: z.string().optional(),
});

export type GoogleTokenResponse = z.infer<typeof googleTokenResponseSchema>;

function googleErrorCode(body: unknown): string {
  const parsed = z
    .object({ error: z.string(), error_description: z.string().optional() })
    .safeParse(body);
  if (!parsed.success) return "unknown";
  return parsed.data.error_description
    ? `${parsed.data.error}: ${parsed.data.error_description}`
    : parsed.data.error;
}

/** Google's token endpoint; null when it rejects the grant. A slow endpoint
 *  rejects with a TimeoutError instead, which callers must not read as a
 *  revoked grant. */
export async function fetchTokens(params: Record<string, string>) {
  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params),
    signal: AbortSignal.timeout(TOKEN_TIMEOUT_MS),
  });
  if (!response.ok) {
    // Google says why in the body (invalid_grant: the sign-in was ended, by
    // the user, by a Testing-mode app after 7 days, or by a password change).
    // Without this line a dead sign-in leaves nothing in the logs.
    const body = await response.json().catch(() => null);
    console.warn("google.oauth.token_refused", {
      grantType: params.grant_type,
      status: response.status,
      error: googleErrorCode(body),
    });
    return null;
  }
  return googleTokenResponseSchema.parse(await response.json());
}
