import { BingService } from "@/server/features/bing/BingService";
import { ChannelService } from "@/server/features/channels/services/ChannelService";
import { getGoogleHealth } from "@/server/features/google/googleHealth";
import { PageScoreService } from "@/server/features/page-score/services/PageScoreService";
import { SeoPlanService } from "@/server/features/seo-lab/services/SeoPlanService";
import { SeoTaskService } from "@/server/features/seo-lab/services/SeoTaskService";
import { attempt } from "@/server/lib/attempt";
import { nextSteps } from "@/shared/channels/channels";
import { toRows } from "@/shared/seo-plan/aggregate";
import { weeklyBrief } from "@/shared/seo-tasks/weekly";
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

/** One ranked list of what to do now, drawn from every source the project has
 *  connected, plus a plain account of which sources could and could not be read. */
async function get(input: { projectId: string; limit: number }) {
  const [plan, google, bing, channels, pages, tasks] = await Promise.all([
    attempt(() => SeoPlanService.getData(input.projectId)),
    getGoogleHealth(input.projectId),
    attempt(() => BingService.getSummary(input.projectId, 28, 300)),
    attempt(() => ChannelService.get(input.projectId)),
    attempt(() => PageScoreService.list(input.projectId)),
    attempt(() => SeoTaskService.list(input.projectId)),
  ]);

  const sources: SourceState[] = [];
  const actions: BriefAction[] = [];

  let googleQueries: Set<string> | null = null;
  const gsc = plan instanceof Error ? null : plan.gsc;
  if (gsc?.status.state === "ok") {
    const rows: SearchRow[] = toRows(gsc.current).map((row) => ({
      ...row,
      ctr: row.impressions > 0 ? row.clicks / row.impressions : 0,
    }));
    googleQueries = new Set(rows.map((r) => r.query.toLowerCase()));
    actions.push(...lowCtrActions(rows), ...strikingActions(rows));
    sources.push({
      name: "Google Search Console",
      state: "read",
      note: `${rows.length} query and page rows, last 28 days.`,
    });
  } else {
    const status = gsc?.status;
    sources.push({
      name: "Google Search Console",
      state: status?.state === "not_connected" ? "not_connected" : "failed",
      note:
        status?.state === "error"
          ? status.message
          : status?.state === "not_connected"
            ? "Connect it in the project's settings."
            : "Couldn't read this source.",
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
  } else if (channels.profiles.length === 0) {
    // A business that sells nothing online shouldn't be told to set up a feed.
    sources.push({
      name: "Product feeds",
      state: "not_connected",
      note: "No sales channel is set up. Skip this unless the site sells products.",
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
  const week = weeklyBrief({
    tasks: tasks instanceof Error ? [] : tasks.tasks,
    search:
      gsc?.status.state === "ok"
        ? {
            rows: toRows(gsc.current),
            previous: toRows(gsc.previous),
            range: {
              start: gsc.ranges.current.startDate,
              end: gsc.ranges.current.endDate,
            },
          }
        : null,
    reconnect: [
      ...(google.searchConsole === "reconnect" ? ["Search Console"] : []),
      ...(google.analytics === "reconnect" ? ["Google Analytics"] : []),
      ...(google.businessProfile === "reconnect"
        ? ["Google Business Profile"]
        : []),
    ],
    now: new Date(),
  });
  return {
    week,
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
