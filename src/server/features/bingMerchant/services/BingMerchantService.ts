import { symmetricDecrypt, symmetricEncrypt } from "better-auth/crypto";
import { z } from "zod";
import { ChannelRepository } from "@/server/features/channels/repositories/ChannelRepository";
import { AppError } from "@/server/lib/errors";
import {
  authorizationUrl,
  BingApiError,
  exchangeCode,
  newCodeVerifier,
  readStoreSummary,
  refreshAccess,
} from "@/server/lib/bingMerchantClient";
import {
  getOptionalEnvValue,
  getRequiredEnvValue,
} from "@/server/lib/runtime-env";
import { monthOf } from "@/shared/channels/channels";
import { parseBmcAddress } from "@/shared/bmc";
import {
  BingMerchantRepository,
  type BingConnection,
} from "../repositories/BingMerchantRepository";

const STATE_TTL_MS = 10 * 60 * 1000;

const stateSchema = z.object({
  userId: z.string(),
  projectId: z.string(),
  organizationId: z.string(),
  storeId: z.string(),
  customerId: z.string().nullable(),
  accountId: z.string().nullable(),
  verifier: z.string(),
  expiresAt: z.number(),
});

/** Plain words for what Microsoft or the Bing API said. */
function explain(error: unknown): string {
  if (!(error instanceof BingApiError)) {
    return "Bing Merchant Center could not be read. Try again in a few minutes.";
  }
  if (error.status === 0) return error.message;
  if (error.status === 400) return `Microsoft said: ${error.message}`;
  // Microsoft sign-in errors carry an AADSTS code; they are not about the store.
  if (error.message.includes("AADSTS"))
    return `Microsoft said: ${error.message}`;
  if (error.status === 401 || error.status === 403) {
    return `Bing would not let this sign-in read that store. Check the Microsoft account is a user on the Merchant Center store, and that the developer token belongs to the same Microsoft Advertising user. Bing said: ${error.message}`;
  }
  if (error.status === 404)
    return "No Bing Merchant Center store with that number.";
  if (error.status === 429)
    return "Bing's limit was reached. It will be tried again tomorrow.";
  return `Bing said: ${error.message}`;
}

async function getStatus(projectId: string) {
  const connection = await BingMerchantRepository.getByProjectId(projectId);
  const hasToken = Boolean(
    (await getOptionalEnvValue("BING_ADS_DEVELOPER_TOKEN"))?.trim(),
  );
  return {
    hasDeveloperToken: hasToken,
    connected: connection !== null,
    storeId: connection?.storeId ?? null,
    approved: connection?.approved ?? null,
    pending: connection?.pending ?? null,
    expiring: connection?.expiring ?? null,
    rejected: connection?.rejected ?? null,
    lastSyncedAt: connection?.lastSyncedAt ?? null,
    lastError: connection?.lastError ?? null,
  };
}

/** The Microsoft sign-in address. Everything the callback needs rides along
 *  encrypted in `state`, and the code verifier never reaches the browser. */
async function startLink(input: {
  userId: string;
  projectId: string;
  organizationId: string;
  address: string;
  origin: string;
}): Promise<string> {
  const parsed = parseBmcAddress(input.address);
  if (!parsed) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Paste the Merchant Center page address from Microsoft Advertising, or the store number.",
    );
  }
  const verifier = newCodeVerifier();
  const state = await symmetricEncrypt({
    key: await getRequiredEnvValue("BETTER_AUTH_SECRET"),
    data: JSON.stringify({
      userId: input.userId,
      projectId: input.projectId,
      organizationId: input.organizationId,
      storeId: parsed.storeId,
      customerId: parsed.customerId,
      accountId: parsed.accountId,
      verifier,
      expiresAt: Date.now() + STATE_TTL_MS,
    }),
  });
  return authorizationUrl({ origin: input.origin, state, verifier });
}

async function writeNumbers(
  connection: BingConnection,
  counts: {
    approved: number;
    pending: number;
    expiring: number;
    rejected: number;
  },
): Promise<void> {
  const projectId = connection.projectId;
  const month = monthOf(new Date());
  const stamp = new Date().toISOString();
  const [metrics, profiles] = await Promise.all([
    ChannelRepository.metrics(projectId),
    ChannelRepository.profiles(projectId),
  ]);
  const before = metrics.find(
    (m) => m.channel === "bing_merchant" && m.month === month,
  );
  // Microsoft's feed has no clicks here, so keep any typed in by hand.
  await ChannelRepository.saveMetric({
    id: before?.id ?? crypto.randomUUID(),
    projectId,
    channel: "bing_merchant",
    month,
    views: before?.views ?? null,
    clicks: before?.clicks ?? null,
    items: counts.approved,
    issues: counts.rejected,
    updatedAt: stamp,
  });
  const profile = profiles.find((p) => p.channel === "bing_merchant");
  await ChannelRepository.saveProfile({
    id: profile?.id ?? crypto.randomUUID(),
    projectId,
    channel: "bing_merchant",
    status: "live",
    account: connection.storeId,
    note: `Read from Bing Merchant Center. ${counts.approved} approved, ${counts.pending} pending, ${counts.expiring} expiring, ${counts.rejected} rejected.`,
    updatedAt: stamp,
  });
}

async function sync(connection: BingConnection): Promise<void> {
  try {
    const key = await getRequiredEnvValue("BETTER_AUTH_SECRET");
    const refresh = await symmetricDecrypt({
      key,
      data: connection.refreshToken,
    });
    const tokens = await refreshAccess(refresh);
    // Microsoft hands out a new refresh token each time. Keep the newest.
    if (tokens.refreshToken) {
      await BingMerchantRepository.saveToken(
        connection.projectId,
        await symmetricEncrypt({ key, data: tokens.refreshToken }),
      );
    }
    const counts = await readStoreSummary({
      accessToken: tokens.accessToken,
      storeId: connection.storeId,
      customerId: connection.customerId,
      accountId: connection.accountId,
    });
    await writeNumbers(connection, counts);
    await BingMerchantRepository.markSynced(connection.projectId, {
      error: null,
      counts,
    });
  } catch (error) {
    await BingMerchantRepository.markSynced(connection.projectId, {
      error: explain(error),
    });
    throw error;
  }
}

/** Finishes the sign-in: checks the store can be read, then saves the grant. */
async function completeLink(input: {
  code: string;
  state: string;
  origin: string;
}): Promise<{ projectId: string }> {
  const key = await getRequiredEnvValue("BETTER_AUTH_SECRET");
  let payload: z.infer<typeof stateSchema>;
  try {
    payload = stateSchema.parse(
      JSON.parse(await symmetricDecrypt({ key, data: input.state })),
    );
  } catch {
    throw new AppError(
      "VALIDATION_ERROR",
      "This sign-in link is not valid. Start again.",
    );
  }
  if (payload.expiresAt < Date.now()) {
    throw new AppError(
      "VALIDATION_ERROR",
      "This sign-in took too long. Start again.",
    );
  }
  let tokens: Awaited<ReturnType<typeof exchangeCode>>;
  try {
    tokens = await exchangeCode({
      code: input.code,
      verifier: payload.verifier,
      origin: input.origin,
    });
  } catch (error) {
    throw new AppError("VALIDATION_ERROR", explain(error));
  }
  if (!tokens.refreshToken) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Microsoft did not allow ongoing access. Try again.",
    );
  }
  try {
    await readStoreSummary({
      accessToken: tokens.accessToken,
      storeId: payload.storeId,
      customerId: payload.customerId,
      accountId: payload.accountId,
    });
  } catch (error) {
    throw new AppError("VALIDATION_ERROR", explain(error));
  }
  await BingMerchantRepository.upsert({
    projectId: payload.projectId,
    organizationId: payload.organizationId,
    storeId: payload.storeId,
    customerId: payload.customerId,
    accountId: payload.accountId,
    refreshToken: await symmetricEncrypt({ key, data: tokens.refreshToken }),
    connectedByUserId: payload.userId,
  });
  await syncProject(payload.projectId);
  return { projectId: payload.projectId };
}

/** The project a sign-in belongs to, so an error can land back on its page. */
async function projectOfState(state: string): Promise<string | null> {
  try {
    const key = await getRequiredEnvValue("BETTER_AUTH_SECRET");
    return stateSchema.parse(
      JSON.parse(await symmetricDecrypt({ key, data: state })),
    ).projectId;
  } catch {
    return null;
  }
}

async function syncProject(projectId: string): Promise<void> {
  const connection = await BingMerchantRepository.getByProjectId(projectId);
  if (!connection)
    throw new AppError("NOT_FOUND", "Bing Merchant Center isn't connected.");
  try {
    await sync(connection);
  } catch (error) {
    throw new AppError("VALIDATION_ERROR", explain(error));
  }
}

/** The scheduled tick: one connection a run keeps the Worker light. */
async function syncDue(): Promise<number> {
  const due = await BingMerchantRepository.listDue(1);
  for (const connection of due) {
    try {
      await sync(connection);
    } catch (error) {
      console.error("bing_merchant.sync_failed", {
        projectId: connection.projectId,
        status: error instanceof BingApiError ? error.status : undefined,
      });
    }
  }
  return due.length;
}

async function disconnect(projectId: string): Promise<void> {
  await BingMerchantRepository.remove(projectId);
}

export const BingMerchantService = {
  getStatus,
  startLink,
  completeLink,
  projectOfState,
  syncProject,
  syncDue,
  disconnect,
};
