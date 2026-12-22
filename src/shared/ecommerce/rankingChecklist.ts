import { sort } from "remeda";
import {
  previousMonth,
  type Entry,
  type Profile,
} from "@/shared/channels/channels";

// What an online store does to be found without paying for ads, for the site
// and for the product listings. Some lines can be judged from numbers we hold
// (is the feed live, how many products have issues). The rest need someone to
// look, so they say how and never claim to be done.

export type ChecklistGroup = "Feed and listings" | "Product pages" | "Site";

export type ChecklistState = "done" | "todo" | "check";

export type ChecklistItem = {
  id: string;
  group: ChecklistGroup;
  title: string;
  /** The mechanism, in one line. */
  why: string;
  how: string;
  /** Where in the app the work or the proof is. */
  where?: "action_plan" | "page_speed" | "google" | "bing";
};

export const CHECKLIST: ChecklistItem[] = [
  {
    id: "gmc-live",
    group: "Feed and listings",
    title: "Google Merchant Center is connected and being read",
    why: "Free listings, Images and Lens all start from the feed. Without a read, nothing here can be judged.",
    how: "Connect it on the Google Merchant Center page, then check last month's numbers arrive.",
    where: "google",
  },
  {
    id: "gmc-free",
    group: "Feed and listings",
    title: "Free listings are switched on",
    why: "Products only appear on the Shopping tab and Images for free when the program is enabled.",
    how: "In Merchant Center open Growth, Manage programs, and turn on free listings.",
  },
  {
    id: "gmc-issues",
    group: "Feed and listings",
    title: "No products stuck with issues",
    why: "A product with an issue is held back from listings, so it can't earn a view.",
    how: "Open Diagnostics, fix the most common reason first (missing identifier, price mismatch, policy), then wait for the next fetch.",
    where: "google",
  },
  {
    id: "feed-ids",
    group: "Feed and listings",
    title: "Brand, GTIN or MPN, price, stock and type on every product",
    why: "Google matches products by identifiers. Missing ones are the usual reason a product doesn't show.",
    how: "Export the feed, filter blanks in brand, gtin and product_type, and fill them from the supplier or the pack.",
  },
  {
    id: "feed-match",
    group: "Feed and listings",
    title: "Feed price and stock match the product page",
    why: "A mismatch is a policy problem, and it also loses the shopper's trust at the click.",
    how: "Spot check ten products: feed price, page price and Offer schema price should be the same number.",
  },
  {
    id: "feed-policies",
    group: "Feed and listings",
    title: "Shipping and returns are set in Merchant Center",
    why: "Shipping cost and return terms show on listings and are a ranking and click factor in Shopping surfaces.",
    how: "Set shipping services and a return policy under Shipping and returns, and match them on the website.",
  },
  {
    id: "feed-titles",
    group: "Feed and listings",
    title: "Titles lead with what people type",
    why: "Listing titles are matched against the search, so the brand, type and size or flavour belong in the first words.",
    how: "Rewrite the top 20 products by views: brand, product type, key attribute. Skip promo words.",
  },
  {
    id: "feed-images",
    group: "Feed and listings",
    title: "Clear main images, with extra angles",
    why: "The picture decides the click on Images, Lens and listings. Rejected images also hold products back.",
    how: "Plain background, 800 pixels or more on the long side, no text or watermark, and 3 to 5 extra images for the top products.",
  },
  {
    id: "bing-live",
    group: "Feed and listings",
    title: "Bing Merchant Center has the same products",
    why: "Bing Shopping and Copilot read their own catalog. A short catalog means missing listings there.",
    how: "Import the Google feed into Bing Merchant Center, then check the product count is close to Google's.",
    where: "bing",
  },
  {
    id: "bing-pending",
    group: "Feed and listings",
    title: "Bing products are approved, not pending",
    why: "Pending products don't serve until reviewed.",
    how: "Look at the pending and rejected counts on the Bing page each month and fix the rejected ones first.",
    where: "bing",
  },
  {
    id: "page-schema",
    group: "Product pages",
    title: "Product and Offer markup on every product page",
    why: "It lets Google read the price, stock, brand and rating without guessing, and makes the page eligible for merchant listings.",
    how: "The Action plan lists product pages with no Product markup. Add price, availability, brand, SKU, shipping and returns.",
    where: "action_plan",
  },
  {
    id: "page-copy",
    group: "Product pages",
    title: "Product descriptions written for this store",
    why: "Copy pasted from a supplier is the same on dozens of sites, so there's nothing for Google to prefer yours for.",
    how: "Start with the products that already get views. Add who it's for, how to use it, what's in the pack and a straight answer to the top question.",
    where: "action_plan",
  },
  {
    id: "page-reviews",
    group: "Product pages",
    title: "Real customer reviews on the page and in markup",
    why: "Stars show in results and reviews add the words shoppers use. Only genuine reviews count.",
    how: "Ask every buyer once, through the store's own review flow, and mark up the rating only if it's visible on the page.",
  },
  {
    id: "page-images",
    group: "Product pages",
    title: "Descriptive image names and alt text",
    why: "Image search can only read the file name, the alt text and the words nearby.",
    how: "Name files after the product, write a plain alt text for each, and keep the image in the page's HTML.",
    where: "action_plan",
  },
  {
    id: "page-links",
    group: "Product pages",
    title: "Every product is linked from a collection",
    why: "A page nothing links to is found late and trusted less.",
    how: "The Action plan flags product pages with no inbound links. Add them to a collection and to related products.",
    where: "action_plan",
  },
  {
    id: "site-collections",
    group: "Site",
    title: "Collection pages have their own intro and answers",
    why: "Collections are what people search for ('almonds online'). A grid of products with no words rarely ranks.",
    how: "Add 100 to 200 words above or below the grid, a short buying guide and 3 to 5 questions answered.",
    where: "action_plan",
  },
  {
    id: "site-sitemap",
    group: "Site",
    title: "Product and collection sitemap submitted, with IndexNow",
    why: "New and changed products get crawled sooner when the search engines are told.",
    how: "Submit the sitemap in Search Console and Bing Webmaster, and send changed URLs through IndexNow.",
  },
  {
    id: "site-urls",
    group: "Site",
    title: "Filter and sort URLs are canonicalised",
    why: "Faceted URLs make thousands of near copies that split signals and waste crawl.",
    how: "Point filtered and sorted URLs to the clean collection with a canonical, and keep them out of the sitemap.",
  },
  {
    id: "site-speed",
    group: "Site",
    title: "Product pages load fast on phones",
    why: "Core Web Vitals are the one page experience measure Google uses directly, and shoppers leave slow pages.",
    how: "Check the slowest product and collection pages on the Page speed screen, starting with image size.",
    where: "page_speed",
  },
  {
    id: "site-offsite",
    group: "Site",
    title: "Same products on Pinterest and the marketplaces",
    why: "These are separate search boxes that also send visits, and they back up your brand name.",
    how: "Upload the same feed to a Pinterest catalog and keep marketplace listings' titles and prices consistent.",
  },
];

const latest = (entries: Entry[], channel: Entry["channel"]): Entry | null =>
  sort(
    entries.filter((e) => e.channel === channel),
    (a, b) => b.month.localeCompare(a.month),
  )[0] ?? null;

/** Which lines the numbers can settle. Everything else stays "check". */
export function checklistStates(input: {
  profiles: Profile[];
  entries: Entry[];
  month: string;
}): Record<string, ChecklistState> {
  const { profiles, entries, month } = input;
  const live = (id: Profile["channel"]) =>
    profiles.find((p) => p.channel === id)?.status === "live";
  const google = latest(entries, "google_merchant");
  const bing = latest(entries, "bing_merchant");
  const fresh = (e: Entry | null) =>
    e !== null && e.month >= previousMonth(month);
  const states: Record<string, ChecklistState> = {};
  for (const item of CHECKLIST) states[item.id] = "check";
  states["gmc-live"] =
    live("google_merchant") && fresh(google) ? "done" : "todo";
  if (google && fresh(google) && google.issues !== null) {
    states["gmc-issues"] = google.issues === 0 ? "done" : "todo";
  }
  states["bing-live"] =
    live("bing_merchant") &&
    fresh(bing) &&
    (bing?.items ?? 0) > 0 &&
    (!google?.items || (bing?.items ?? 0) >= google.items * 0.5)
      ? "done"
      : "todo";
  if (bing && fresh(bing) && bing.issues !== null) {
    states["bing-pending"] = bing.issues === 0 ? "done" : "todo";
  }
  return states;
}

export function checklistProgress(states: Record<string, ChecklistState>) {
  const values = Object.values(states);
  return {
    done: values.filter((s) => s === "done").length,
    todo: values.filter((s) => s === "todo").length,
    check: values.filter((s) => s === "check").length,
  };
}

/** Months with any feed numbers, newest first, up to `limit`. */
export function feedMonths(entries: Entry[], limit = 6): string[] {
  return sort([...new Set(entries.map((e) => e.month))], (a, b) =>
    b.localeCompare(a),
  ).slice(0, limit);
}
