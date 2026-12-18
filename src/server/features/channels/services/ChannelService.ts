import { AppError } from "@/server/lib/errors";
import {
  CHANNEL_IDS,
  CHANNEL_STATUSES,
  isMonth,
  monthOf,
  type ChannelId,
  type Entry,
  type Profile,
} from "@/shared/channels/channels";
import { ChannelRepository } from "../repositories/ChannelRepository";

const MAX_NUMBER = 1_000_000_000_000;

function known<T extends string>(list: readonly T[], value: string): T | null {
  return list.find((item) => item === value) ?? null;
}

async function get(projectId: string): Promise<{
  profiles: Profile[];
  entries: Entry[];
  month: string;
}> {
  const [profiles, metrics] = await Promise.all([
    ChannelRepository.profiles(projectId),
    ChannelRepository.metrics(projectId),
  ]);
  return {
    month: monthOf(new Date()),
    profiles: profiles.map((p) => ({
      channel: p.channel,
      status: p.status,
      account: p.account,
      note: p.note,
    })),
    entries: metrics.map((m) => ({
      channel: m.channel,
      month: m.month,
      views: m.views,
      clicks: m.clicks,
      items: m.items,
      issues: m.issues,
    })),
  };
}

async function saveProfile(input: {
  projectId: string;
  channel: string;
  status: string;
  account: string | null;
  note: string | null;
}) {
  const channel = known(CHANNEL_IDS, input.channel);
  const status = known(CHANNEL_STATUSES, input.status);
  if (!channel || !status)
    throw new AppError("VALIDATION_ERROR", "Pick a channel and a status.");
  await ChannelRepository.saveProfile({
    id: crypto.randomUUID(),
    projectId: input.projectId,
    channel,
    status,
    account: input.account?.trim() || null,
    note: input.note?.trim() || null,
    updatedAt: new Date().toISOString(),
  });
}

async function saveMetric(input: {
  projectId: string;
  channel: string;
  month: string;
  views: number | null;
  clicks: number | null;
  items: number | null;
  issues: number | null;
}) {
  const channel = known(CHANNEL_IDS, input.channel);
  if (!channel) throw new AppError("VALIDATION_ERROR", "Pick a channel.");
  if (!isMonth(input.month) || input.month > monthOf(new Date()))
    throw new AppError(
      "VALIDATION_ERROR",
      "Pick a month that has started, like 2026-11.",
    );
  const numbers = [input.views, input.clicks, input.items, input.issues];
  if (numbers.every((n) => n === null))
    throw new AppError("VALIDATION_ERROR", "Enter at least one number.");
  if (numbers.some((n) => n !== null && (n < 0 || n > MAX_NUMBER)))
    throw new AppError("VALIDATION_ERROR", "Numbers can't be negative.");
  await ChannelRepository.saveMetric({
    id: crypto.randomUUID(),
    projectId: input.projectId,
    channel,
    month: input.month,
    views: input.views,
    clicks: input.clicks,
    items: input.items,
    issues: input.issues,
    updatedAt: new Date().toISOString(),
  });
}

async function removeMetric(
  projectId: string,
  channel: ChannelId,
  month: string,
) {
  await ChannelRepository.removeMetric(projectId, channel, month);
}

export const ChannelService = { get, saveProfile, saveMetric, removeMetric };
