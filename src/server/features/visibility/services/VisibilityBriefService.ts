import { BingService } from "@/server/features/bing/BingService";
import { ChannelService } from "@/server/features/channels/services/ChannelService";
import { GscService } from "@/server/features/gsc/services/GscService";
import { PageScoreService } from "@/server/features/page-score/services/PageScoreService";
import { SeoTaskService } from "@/server/features/seo-lab/services/SeoTaskService";
import { nextSteps } from "@/shared/channels/channels";
import {
  bingActions,
  lowCtrActions,
  pageActions,
  rankActions,
  strikingActions,
  type BriefAction,
  type SearchRow,
} from "@/shared/visibility/brief";

type SourceState = {
  name: string;
  state: "read" | "not_connected" | "failed";
  note: string;
};

async function attempt<T>(read: () => Promise<T>): Promise<T | Error> {
  try {
    return await read();
  } catch (error) {
    return error instanceof Error ? error : new Error("Could not read it.");
  }
}

function searchRows(
  rows: Array<{
    keys?: string[];
    clicks: number;
    impressions: number;
    ctr: number;
    position?: number;
  }>,
): SearchRow[] {
  return rows.flatMap((row) => {
    const [query, page] = row.keys ?? [];
    if (!query || !page || row.position === undefined) return [];
    return [{ query, page, ...pick(row) }];
  });
}

function pick(row: {
  clicks: number;
  impressions: number;
  ctr: number;
  position?: number;
}) {
  return {
    clicks: row.clicks,
    impressions: row.impressions,
    ctr: row.ctr,
    position: row.position ?? 0,
  };
}

/** One ranked list of what to do now, drawn from every source the project has
 *  connected, plus a plain account of which sources could and could not be read. */
async function get(input: { projectId: string; limit: number }) {
  const [gsc, bing, channels, pages, tasks] = await Promise.all([
    attempt(() =>
      GscService.getPerformance({
        projectId: input.projectId,
        dimensions: ["query", "page"],
        dateRange: "last_28_days",
        rowLimit: 5000,
      }),
    ),
    attempt(() => BingService.getSummary(input.projectId, 28, 300)),
    attempt(() => ChannelService.get(input.projectId)),
    attempt(() => PageScoreService.list(input.projectId)),
    attempt(() => SeoTaskService.list(input.projectId)),
  ]);

  const sources: SourceState[] = [];
  const actions: BriefAction[] = [];

  let googleQueries: Set<string> | null = null;
  if (gsc instanceof Error) {
    sources.push({
      name: "Google Search Console",
      state: gsc.name === "GscNotConnectedError" ? "not_connected" : "failed",
      note: gsc.message,
    });
  } else {
    const rows = searchRows(gsc.rows);
    googleQueries = new Set(rows.map((r) => r.query.toLowerCase()));
    actions.push(...lowCtrActions(rows), ...strikingActions(rows));
    sources.push({
      name: "Google Search Console",
      state: "read",
      note: `${rows.length} query and page rows, last 28 days.`,
    });
  }

  if (bing instanceof Error) {
    sources.push({
      name: "Bing Webmaster",
      state: "failed",
      note: bing.message,
    });
  } else if (!bing.connected) {
    sources.push({
      name: "Bing Webmaster",
      state: "not_connected",
      note: "Add BING_WEBMASTER_API_KEY to read Bing queries and trends.",
    });
  } else if (bing.summary) {
    actions.push(...bingActions(bing.summary.queries, googleQueries));
    sources.push({
      name: "Bing Webmaster",
      state: "read",
      note: `${bing.summary.queries.length} queries, last 28 days.`,
    });
  }

  if (channels instanceof Error) {
    sources.push({
      name: "Product feeds",
      state: "failed",
      note: channels.message,
    });
  } else {
    for (const step of nextSteps(channels)) {
      actions.push({
        key: `ecommerce:${step.key}`,
        source: "ecommerce",
        kind: "feed",
        title: step.title,
        why: step.detail,
        evidence: `Channel ${step.channel}.`,
        estClicks: null,
        priority: step.priority,
        next: "get_ecommerce_channels",
      });
    }
    sources.push({
      name: "Product feeds",
      state: "read",
      note: `${channels.profiles.length} channels tracked.`,
    });
  }

  if (pages instanceof Error) {
    sources.push({
      name: "Page scores",
      state: "failed",
      note: pages.message,
    });
  } else {
    actions.push(...pageActions(pages.pages));
    sources.push({
      name: "Page scores",
      state: "read",
      note: `${pages.pages.length} pages scored.`,
    });
  }

  const openTasks = tasks instanceof Error ? null : countOpen(tasks.tasks);
  return {
    sources,
    openTasks,
    actions: rankActions(actions, input.limit),
    totalActions: actions.length,
  };
}

function countOpen(tasks: Array<{ status: string }>): number {
  return tasks.filter((t) => t.status === "open" || t.status === "doing")
    .length;
}

export const VisibilityBriefService = { get };
