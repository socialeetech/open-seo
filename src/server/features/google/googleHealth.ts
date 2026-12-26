import { Ga4ConnectionRepository } from "@/server/features/ga4/repositories/Ga4ConnectionRepository";
import { getGoogleAccessMode } from "@/server/features/google/googleAccess";
import { getGoogleAccessToken } from "@/server/features/google/googleOAuth";
import { GbpExtraLocationRepository } from "@/server/features/local-seo/repositories/GbpExtraLocationRepository";
import { GbpRepository } from "@/server/features/local-seo/repositories/GbpRepository";
import { GscConnectionRepository } from "@/server/features/gsc/repositories/GscConnectionRepository";
import { GA4_OAUTH_PROVIDER_ID } from "@/shared/ga4";
import { GBP_OAUTH_PROVIDER_ID } from "@/shared/gbp";
import { GSC_OAUTH_PROVIDER_ID } from "@/shared/gsc";

type GoogleState = "connected" | "reconnect" | "not_connected";

// Google being slow or out of reach says nothing about the sign-in.
const UNREACHABLE = new Set(["TimeoutError", "AbortError", "TypeError"]);

async function stateOf(
  providerId: string,
  connection: { userId: string; accountId: string | null } | null,
): Promise<GoogleState> {
  if (!connection) return "not_connected";
  // The gateway holds the sign-in there, and says so on the read itself.
  if ((await getGoogleAccessMode()) === "gateway") return "connected";
  try {
    await getGoogleAccessToken({
      userId: connection.userId,
      providerId,
      accountId: connection.accountId ?? undefined,
    });
    return "connected";
  } catch (error) {
    return error instanceof Error && UNREACHABLE.has(error.name)
      ? "connected"
      : "reconnect";
  }
}

/**
 * Whether the project's Google sign-ins still work. A saved connection row only
 * says someone connected once: Google can end the grant at any time, and every
 * read fails from then on.
 */
export async function getGoogleHealth(projectId: string) {
  const [gsc, ga4, gbpLinks, gbpExtras] = await Promise.all([
    GscConnectionRepository.getByProjectId(projectId),
    Ga4ConnectionRepository.getByProjectId(projectId),
    GbpRepository.listLinks(projectId),
    GbpExtraLocationRepository.listByProjectId(projectId),
  ]);
  // Every profile linked to the project was linked through someone's grant.
  const gbp = [...gbpLinks, ...gbpExtras][0];
  const [searchConsole, analytics, businessProfile] = await Promise.all([
    stateOf(
      GSC_OAUTH_PROVIDER_ID,
      gsc && { userId: gsc.connectedByUserId, accountId: gsc.gscAccountId },
    ),
    stateOf(
      GA4_OAUTH_PROVIDER_ID,
      ga4 && { userId: ga4.connectedByUserId, accountId: ga4.ga4AccountId },
    ),
    stateOf(
      GBP_OAUTH_PROVIDER_ID,
      gbp && { userId: gbp.connectedByUserId, accountId: gbp.googleAccountId },
    ),
  ]);
  return { searchConsole, analytics, businessProfile };
}
