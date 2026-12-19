import {
  buildFunnel,
  findings,
  type FindingInput,
} from "@/shared/page-deep-dive/analysis";
import type { getPageJourney, getPageTraffic } from "@/serverFunctions/seoLab";

export type Traffic = Awaited<ReturnType<typeof getPageTraffic>>;
export type Journey = NonNullable<
  Awaited<ReturnType<typeof getPageJourney>>["data"]
>;

/** The search numbers, or null when Search Console didn't answer. */
export function searchTotals(traffic: Traffic | undefined) {
  return traffic?.search.status.state === "ok" ? traffic.search.totals : null;
}

export function funnelOf(traffic: Traffic | undefined) {
  const search = searchTotals(traffic);
  const ga = traffic?.ga.data ?? null;
  return buildFunnel({
    impressions: search?.impressions ?? null,
    clicks: search?.clicks ?? null,
    organicVisits: ga?.organic?.sessions ?? null,
    engagedVisits: ga?.organic?.engaged ?? null,
    leads: ga?.organic ? ga.organic.keyEvents : null,
  });
}

/** A device where people stay far less than on the best one. */
function deviceGap(flow: Journey | null, views: number) {
  const timed = (flow?.devices ?? []).filter(
    (d) => d.users >= 20 && d.avgSeconds !== null,
  );
  const best = timed.reduce(
    (a, d) => ((d.avgSeconds ?? 0) > (a?.avgSeconds ?? 0) ? d : a),
    timed[0],
  );
  if (!best) return null;
  const slow = timed.find(
    (d) =>
      d.name !== best.name &&
      d.views >= views * 0.3 &&
      (d.avgSeconds ?? 0) < (best.avgSeconds ?? 0) * 0.5,
  );
  return slow
    ? {
        slow: slow.name,
        seconds: slow.avgSeconds ?? 0,
        best: best.name,
        bestSeconds: best.avgSeconds ?? 0,
      }
    : null;
}

function internalShare(flow: Journey | null) {
  if (!flow || flow.referrers.total === 0) return null;
  const internal =
    flow.referrers.byKind.find((k) => k.kind === "internal")?.views ?? 0;
  return internal / flow.referrers.total;
}

export function findingsOf(traffic: Traffic | undefined, flow: Journey | null) {
  const search = searchTotals(traffic);
  const ga = traffic?.ga.data ?? null;
  const input: FindingInput = {
    position: search?.position ?? null,
    impressions: search?.impressions ?? null,
    clicks: search?.clicks ?? null,
    organicVisits: ga?.organic?.sessions ?? null,
    organicEngagementRate: ga?.organic?.engagementRate ?? null,
    landingSeconds: ga?.landing?.avgSeconds ?? null,
    pageSeconds: ga?.page.avgSeconds ?? null,
    views: ga?.page.views ?? null,
    landings: ga?.landing?.sessions ?? null,
    scrollRate: ga?.scrollRate ?? null,
    keyEvents: ga ? ga.page.keyEvents : null,
    internalShare: internalShare(flow),
    topChannelShare: ga?.channels[0]?.share ?? null,
    topChannel: ga?.channels[0]?.name ?? null,
    deviceGap: deviceGap(flow, ga?.page.views ?? 0),
  };
  return findings(input);
}
