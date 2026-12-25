import { z } from "zod";
import { readSerps } from "@/server/features/keywords/services/research/serpReads";
import { DropWatchRepository } from "@/server/features/seo-lab/repositories/DropWatchRepository";
import { buildCacheKey } from "@/server/lib/r2-cache";
import { describeError } from "@/server/lib/errors";
import { paidLookRequest } from "@/shared/drop-watch/diagnose";

// One look at Google's live results for a drop the free checks couldn't
// explain. It runs only after a person approved that exact request.

const TOP = 5;
/** A search still not back by then won't be; asking again would cost again. */
const GIVE_UP_AFTER_MS = 60 * 60 * 1000;
const lines = z.array(z.string()).catch([]);
const bareDomain = (domain: string) =>
  domain
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/.*$/, "")
    .toLowerCase();

type Approved = Awaited<
  ReturnType<typeof DropWatchRepository.listApproved>
>[number];

/** What the look found, or null while Google's results aren't back yet. */
async function look(task: Approved, query: string): Promise<string[] | null> {
  const search = {
    keyword: query,
    locationCode: task.locationCode,
    languageCode: task.languageCode,
    depth: 10,
    device: "mobile" as const,
  };
  const [outcome] = await readSerps(
    {
      userId: "system",
      userEmail: "system@openseo.so",
      organizationId: task.organizationId,
      projectId: task.projectId,
    },
    [
      {
        query: search,
        // The same approval never buys a second search.
        receiptKey: await buildCacheKey("drop-watch:look", {
          ...search,
          taskId: task.id,
          approvedAt: task.approvedAt,
        }),
      },
    ],
  );
  if (outcome.status === "processing") {
    const waited = Date.now() - new Date(task.approvedAt).getTime();
    return waited > GIVE_UP_AFTER_MS
      ? ["The paid look at Google's results didn't come back."]
      : null;
  }
  if (outcome.status === "failed") throw outcome.error;
  const own = bareDomain(task.domain ?? "");
  const organic = outcome.items.filter((item) => item.type === "organic");
  const mine = organic.find((item) => {
    const domain = bareDomain(item.domain ?? "");
    return own !== "" && (domain === own || domain.endsWith(`.${own}`));
  });
  return [
    `Google now, on a phone, for "${query}": ${organic
      .slice(0, TOP)
      .map((item, i) => `${i + 1}. ${item.domain ?? "unknown"}`)
      .join(", ")}.`,
    mine
      ? `You are at spot ${mine.rank_group ?? "unknown"}: ${mine.url ?? own}`
      : "You are not on the first page.",
  ];
}

export async function runApprovedLooks() {
  for (const task of await DropWatchRepository.listApproved()) {
    if (!task.query || task.proposal !== paidLookRequest(task.query)) continue;
    let found: string[] | null;
    try {
      found = await look(task, task.query);
    } catch (error) {
      console.error("[drop-watch] paid look failed:", describeError(error));
      found = ["The paid look at Google's results failed."];
    }
    if (found)
      await DropWatchRepository.saveLook(task.projectId, task.id, [
        ...lines.parse(JSON.parse(task.evidence)),
        ...found,
      ]);
  }
}
