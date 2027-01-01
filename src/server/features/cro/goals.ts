import {
  CRO_DAYS,
  num,
  onSite,
  reports,
  str,
} from "@/server/features/cro/analyticsReports";
import type { SiteType } from "@/shared/cro/types";

export const COMMERCE: Array<[string, string]> = [
  ["view_item", "Saw a product"],
  ["add_to_cart", "Added to cart"],
  ["begin_checkout", "Started checkout"],
  ["purchase", "Bought"],
];
const COMMERCE_EVENTS = new Set([
  ...COMMERCE.map(([event]) => event),
  "view_cart",
  "add_payment_info",
  "add_shipping_info",
]);
/** Key events these can never be a conversion, however they are marked. */
const NOT_GOALS = new Set([
  "page_view",
  "session_start",
  "first_visit",
  "user_engagement",
  "scroll",
  "view_item",
  "view_item_list",
]);
/** A "conversion" in most visits is a page view by another name. */
const TOO_COMMON = 0.6;

/** What kind of site this is and what it counts as a conversion. */
export async function readGoals(
  projectId: string,
  domain: string,
  saved: { siteType: SiteType | null; goalEvent: string | null },
) {
  const { range, rows } = await reports(
    projectId,
    CRO_DAYS,
    [
      {
        dimensions: ["eventName"],
        metrics: ["sessions", "keyEvents"],
        dimensionFilter: onSite(domain),
        orderMetric: "sessions",
        limit: 250,
      },
    ],
    1,
  );
  const events = (rows[0] ?? []).map((r) => ({
    name: str(r.eventName),
    sessions: num(r.sessions),
    key: num(r.keyEvents) > 0,
  }));
  const visits = Math.max(0, ...events.map((e) => e.sessions));
  const sells = events.some(
    (e) => e.name === "purchase" || e.name === "add_to_cart",
  );
  const siteType = saved.siteType ?? (sells ? "ecommerce" : "leads");
  const marked = events.filter(
    (e) => e.key && !(siteType === "leads" && COMMERCE_EVENTS.has(e.name)),
  );
  const empty = marked.filter(
    (e) => NOT_GOALS.has(e.name) || e.sessions > visits * TOO_COMMON,
  );
  const goals = saved.goalEvent
    ? [saved.goalEvent]
    : siteType === "ecommerce"
      ? ["purchase"]
      : marked.filter((e) => !empty.includes(e)).map((e) => e.name);
  return {
    range,
    siteType,
    goals,
    emptyGoals: saved.goalEvent ? [] : empty.map((e) => e.name),
    events: events.map((e) => e.name),
  };
}
export type Goals = Awaited<ReturnType<typeof readGoals>>;
