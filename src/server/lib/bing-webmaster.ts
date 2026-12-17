import { AppError } from "@/server/lib/errors";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";

// Bing Webmaster API, JSON/HTTP flavour (the SOAP and POX ones were retired on
// 31 August 2026). Free; the key is created in Bing Webmaster Tools settings.

const BASE = "https://ssl.bing.com/webmaster/api.svc/json";

export async function hasBingKey(): Promise<boolean> {
  return Boolean((await getOptionalEnvValue("BING_WEBMASTER_API_KEY"))?.trim());
}

export async function bingGet(
  method: "GetRankAndTrafficStats" | "GetQueryStats" | "GetPageStats",
  siteUrl: string,
): Promise<unknown> {
  const key = (await getOptionalEnvValue("BING_WEBMASTER_API_KEY"))?.trim();
  if (!key) {
    throw new AppError(
      "UPSTREAM_UNAVAILABLE",
      "Bing Webmaster is not connected.",
    );
  }
  const url = new URL(`${BASE}/${method}`);
  url.searchParams.set("siteUrl", siteUrl);
  url.searchParams.set("apikey", key);
  const response = await fetch(url, {
    redirect: "manual",
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new AppError(
      "UPSTREAM_UNAVAILABLE",
      response.status === 401 || response.status === 403
        ? "Bing rejected the API key."
        : "Bing Webmaster could not return data for this site. Check the site is verified there.",
    );
  }
  return response.json();
}
