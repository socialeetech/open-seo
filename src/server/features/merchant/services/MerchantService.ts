import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { account } from "@/db/schema";
import { ChannelRepository } from "@/server/features/channels/repositories/ChannelRepository";
import { hasGoogleOAuthConfig } from "@/server/features/google/oauth-config";
import { AppError } from "@/server/lib/errors";
import {
  createMerchantClient,
  MerchantApiError,
} from "@/server/lib/merchantClient";
import {
  GMC_OAUTH_PROVIDER_ID,
  GMC_PERFORMANCE_MONTHS,
  MERCHANT_ID_PATTERN,
} from "@/shared/gmc";
import { monthOf } from "@/shared/channels/channels";
import {
  MerchantConnectionRepository,
  type MerchantConnection,
} from "../repositories/MerchantConnectionRepository";

async function firstGrant(userId: string) {
  const rows = await db
    .select({ accountId: account.accountId })
    .from(account)
    .where(
      and(
        eq(account.userId, userId),
        eq(account.providerId, GMC_OAUTH_PROVIDER_ID),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

async function getStatus(projectId: string, userId: string) {
  const [connection, grant, configured] = await Promise.all([
    MerchantConnectionRepository.getByProjectId(projectId),
    firstGrant(userId),
    hasGoogleOAuthConfig(),
  ]);
  return {
    configured,
    hasGrant: grant !== null,
    connected: connection !== null,
    merchantId: connection?.merchantId ?? null,
    displayName: connection?.displayName ?? null,
    connectedByEmail: connection?.connectedAccountEmail ?? null,
    lastSyncedAt: connection?.lastSyncedAt ?? null,
    lastError: connection?.lastError ?? null,
  };
}

/** Plain words for what Google said, with the fix when it is one we know. */
function explain(error: unknown): string {
  if (!(error instanceof MerchantApiError)) {
    return "Merchant Center could not be read. Try again in a few minutes.";
  }
  const text = error.message;
  if (error.status === 403 && /has not been used|disabled/i.test(text)) {
    return "The Merchant API is switched off in the Google Cloud project OpenSEO signs in with. Turn on Merchant API there, wait a minute and try again.";
  }
  if (error.status === 401 || error.status === 403) {
    return `Google would not let this account read that Merchant Center. Check it is a user on the account. Google said: ${text}`;
  }
  if (error.status === 404) {
    return "No Merchant Center account with that number.";
  }
  if (error.status === 429) {
    return "Google's limit was reached. It will be tried again tomorrow.";
  }
  return text;
}

function needsRegistration(error: unknown): boolean {
  return (
    error instanceof MerchantApiError &&
    (error.status === 401 || error.status === 403) &&
    /regist/i.test(error.message)
  );
}

async function connect(input: {
  projectId: string;
  organizationId: string;
  userId: string;
  merchantId: string;
}): Promise<void> {
  const merchantId = input.merchantId.trim();
  if (!MERCHANT_ID_PATTERN.test(merchantId)) {
    throw new AppError(
      "VALIDATION_ERROR",
      "A Merchant Center ID is only digits, like 290165813.",
    );
  }
  const grant = await firstGrant(input.userId);
  if (!grant) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Sign in with Google for Merchant Center first.",
    );
  }
  const client = createMerchantClient({
    userId: input.userId,
    googleAccountId: grant.accountId,
  });
  const email = await client.getEmail().catch(() => null);
  let displayName: string | null;
  try {
    displayName = await readAccount(client, merchantId, email);
  } catch (error) {
    throw new AppError("VALIDATION_ERROR", explain(error));
  }
  await MerchantConnectionRepository.upsert({
    projectId: input.projectId,
    organizationId: input.organizationId,
    merchantId,
    displayName,
    connectedByUserId: input.userId,
    googleAccountId: grant.accountId,
    connectedAccountEmail: email,
  });
}

async function readAccount(
  client: ReturnType<typeof createMerchantClient>,
  merchantId: string,
  email: string | null,
): Promise<string | null> {
  try {
    return (await client.getAccount(merchantId)).displayName;
  } catch (error) {
    if (!needsRegistration(error) || !email) throw error;
    await client.registerProject(merchantId, email);
    return (await client.getAccount(merchantId)).displayName;
  }
}

function startOfWindow(now: Date): string {
  const start = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth() - (GMC_PERFORMANCE_MONTHS - 1),
      1,
    ),
  );
  return start.toISOString().slice(0, 10);
}

/** Reads Merchant Center and writes this month's numbers (and the clicks and
 *  impressions of the months before) into the Channels screen. */
async function sync(connection: MerchantConnection): Promise<void> {
  const client = createMerchantClient({
    userId: connection.connectedByUserId,
    googleAccountId: connection.googleAccountId,
  });
  try {
    const counts = await client.getProductCounts(connection.merchantId);
    const now = new Date();
    // Clicks and impressions are a bonus: a store with no free listings yet
    // still gets its product counts.
    const performance = await client
      .getMonthlyPerformance(
        connection.merchantId,
        startOfWindow(now),
        now.toISOString().slice(0, 10),
      )
      .catch(() => []);

    const projectId = connection.projectId;
    const existing = await ChannelRepository.metrics(projectId);
    const thisMonth = monthOf(now);
    const stamp = new Date().toISOString();
    const months = new Set([thisMonth, ...performance.map((p) => p.month)]);
    for (const month of months) {
      const perf = performance.find((p) => p.month === month);
      const before = existing.find(
        (m) => m.channel === "google_merchant" && m.month === month,
      );
      const current = month === thisMonth;
      await ChannelRepository.saveMetric({
        id: before?.id ?? crypto.randomUUID(),
        projectId,
        channel: "google_merchant",
        month,
        views: perf?.impressions ?? before?.views ?? null,
        clicks: perf?.clicks ?? before?.clicks ?? null,
        items: current ? counts.approved : (before?.items ?? null),
        issues: current ? counts.disapproved : (before?.issues ?? null),
        updatedAt: stamp,
      });
    }

    const profiles = await ChannelRepository.profiles(projectId);
    const profile = profiles.find((p) => p.channel === "google_merchant");
    const note = `Read from Merchant Center. ${counts.total} products: ${counts.approved} approved, ${counts.pending} pending, ${counts.disapproved} disapproved.`;
    await ChannelRepository.saveProfile({
      id: profile?.id ?? crypto.randomUUID(),
      projectId,
      channel: "google_merchant",
      status: "live",
      account: connection.merchantId,
      note,
      updatedAt: stamp,
    });
    await MerchantConnectionRepository.markSynced(projectId, { error: null });
  } catch (error) {
    await MerchantConnectionRepository.markSynced(connection.projectId, {
      error: explain(error),
    });
    throw error;
  }
}

async function syncProject(projectId: string): Promise<void> {
  const connection =
    await MerchantConnectionRepository.getByProjectId(projectId);
  if (!connection) {
    throw new AppError("NOT_FOUND", "Merchant Center isn't connected.");
  }
  try {
    await sync(connection);
  } catch (error) {
    throw new AppError("VALIDATION_ERROR", explain(error));
  }
}

/** The scheduled tick: one connection a run keeps the Worker light. */
async function syncDue(): Promise<number> {
  const due = await MerchantConnectionRepository.listDue(1);
  for (const connection of due) {
    try {
      await sync(connection);
    } catch (error) {
      console.error("merchant.sync_failed", {
        projectId: connection.projectId,
        status: error instanceof MerchantApiError ? error.status : undefined,
      });
    }
  }
  return due.length;
}

async function disconnect(projectId: string): Promise<void> {
  await MerchantConnectionRepository.deleteByProjectId(projectId);
}

export const MerchantService = {
  getStatus,
  connect,
  syncProject,
  syncDue,
  disconnect,
};
