import { sort } from "remeda";

// Free places beyond Google's blue links where a business can be found. Each
// is a feed, a profile or a channel that sends visits without paid ads. None of
// them can be read for us yet except Google Merchant Center, which fills itself
// once it is connected. For the rest the team types in a month's numbers and
// this file turns them into what to do next.

export const CHANNEL_IDS = [
  "google_merchant",
  "bing_merchant",
  "pinterest",
  "youtube",
  "google_discover",
  "google_images",
  "apple_business",
  "marketplaces",
  "directories",
] as const;
export type ChannelId = (typeof CHANNEL_IDS)[number];

export const CHANNEL_STATUSES = [
  "not_started",
  "setting_up",
  "live",
  "not_needed",
] as const;
export type ChannelStatus = (typeof CHANNEL_STATUSES)[number];

export const STATUS_LABEL: Record<ChannelStatus, string> = {
  not_started: "Not started",
  setting_up: "Setting up",
  live: "Live",
  not_needed: "Not for this client",
};

export const FIELDS = ["views", "clicks", "items", "issues"] as const;
export type Field = (typeof FIELDS)[number];

export type Channel = {
  id: ChannelId;
  name: string;
  group: "Product feeds" | "Content" | "Local and listings" | "Marketplaces";
  /** One line on what it is and why it sends visits. */
  blurb: string;
  /** Who it suits, in plain words. */
  suits: string;
  /** What each number means here. A field left out isn't used. */
  labels: Partial<Record<Field, string>>;
  /** Where to read this month's numbers. */
  whereToLook: string;
  /** Doing it right, short and specific. */
  improve: string[];
  /** A page to open for it, when the address is stable. */
  link?: string;
};

export const CHANNELS: Channel[] = [
  {
    id: "google_merchant",
    name: "Google Merchant Center",
    group: "Product feeds",
    blurb:
      "Your product feed. It puts products on the Shopping tab, Google Images, Lens and shopping answers in AI Mode, and free listings cost nothing.",
    suits: "Anyone who sells products on their own site.",
    labels: {
      views: "Impressions on Google listings",
      clicks: "Clicks on Google listings",
      items: "Products approved",
      issues: "Disapproved products",
    },
    whereToLook:
      "Filled in each day once Merchant Center is connected. By hand: Performance for views and clicks, Products then Diagnostics for approved and disapproved counts.",
    improve: [
      "Turn on free listings under Growth, Manage programs, and keep the feed fresh with a daily fetch.",
      "Fill brand, GTIN, price, availability and product type on every product. Missing identifiers are the common reason products don't show.",
      "Make the price and stock in the feed match the product page, and add Product and Offer schema to the page.",
      "Add shipping and return details. Use clean photos on a plain background, 800 pixels or more on the long side.",
      "Put the brand and the main attribute in the title, such as the size, type or flavour. Fix disapprovals first.",
    ],
    link: "https://merchants.google.com/",
  },
  {
    id: "bing_merchant",
    name: "Bing Merchant Center",
    group: "Product feeds",
    blurb:
      "The same idea for Bing Shopping, Copilot and Microsoft's shopping results. Smaller in India, but the Google feed can be imported.",
    suits: "Anyone who already has a Google product feed.",
    labels: {
      views: "Impressions",
      clicks: "Clicks",
      items: "Products approved",
      issues: "Disapproved products",
    },
    whereToLook:
      "Bing Merchant Center, Overview and the Reports tab. It sits inside a Microsoft Advertising account.",
    improve: [
      "Import the Google Merchant Center feed instead of building a second one, then check the product count matches.",
      "Use the same identifiers, prices and availability as Google, so the two never disagree.",
      "Check the store's domain is verified, and look at the product issues list once a month.",
    ],
  },
  {
    id: "pinterest",
    name: "Pinterest catalog",
    group: "Product feeds",
    blurb:
      "Product pins keep sending visits for months, far longer than a social post. Strong for food, home, wellness and gifting.",
    suits: "Visual products: food, decor, wellness, fashion, gifts.",
    labels: {
      views: "Impressions",
      clicks: "Outbound clicks",
      items: "Products in the catalog",
      issues: "Products with errors",
    },
    whereToLook:
      "Pinterest Analytics, Overview, then the catalog's page for product counts and errors.",
    improve: [
      "Claim the website and turn on rich pins, so pins show live price and stock.",
      "Upload the same product feed as Google, and let Pinterest turn each product into a pin.",
      "Write pin titles and descriptions the way people search, not as ad copy.",
    ],
    link: "https://analytics.pinterest.com/",
  },
  {
    id: "youtube",
    name: "YouTube",
    group: "Content",
    blurb:
      "The second biggest search engine. Videos also show up inside Google results, and AI answers often quote them.",
    suits: "Anyone who can show how a product or service works.",
    labels: {
      views: "Impressions",
      clicks: "Views from search",
      items: "Videos published",
    },
    whereToLook:
      "YouTube Studio, Analytics, Reach for impressions, and Traffic source for views from YouTube search.",
    improve: [
      "Put the main search phrase in the title and the first line of the description, with the website link above the fold.",
      "Add chapters and a clean transcript. Both help Google show the right moment.",
      "Answer one question per video, and link each video from the matching page on the website.",
    ],
    link: "https://studio.youtube.com/",
  },
  {
    id: "google_discover",
    name: "Google Discover",
    group: "Content",
    blurb:
      "Visits with no search behind them. Google shows articles it thinks a person will like. Spiky, but a single story can send a month of traffic.",
    suits: "Anyone who publishes articles with strong images.",
    labels: {
      views: "Impressions",
      clicks: "Clicks",
    },
    whereToLook:
      "Search Console, Performance, Discover. It appears only once the site has had Discover traffic.",
    improve: [
      "Use large images, at least 1200 pixels wide, and allow large previews with the max-image-preview setting.",
      "Write titles that say what the story is without bait. Discover drops pages with clickbait headlines.",
      "Publish about topics the site already has authority on, and keep dates honest.",
    ],
  },
  {
    id: "google_images",
    name: "Google Images and Lens",
    group: "Content",
    blurb:
      "People find products and recipes by picture. Image search sends visits that never show in the normal web results.",
    suits: "Products, food, places and anything people judge by looking.",
    labels: {
      views: "Impressions",
      clicks: "Clicks",
    },
    whereToLook: "Search Console, Performance, then Search type: Image.",
    improve: [
      "Give each image a descriptive file name and short, honest alt text.",
      "Put the image near the text that explains it, and keep it in the page's HTML rather than a background.",
      "Add the images to the sitemap, and serve them in WebP at a sensible size.",
    ],
  },
  {
    id: "apple_business",
    name: "Apple Business Connect",
    group: "Local and listings",
    blurb:
      "Feeds Apple Maps, Siri and Wallet. Almost nobody claims it, and iPhone users in India search on Maps more than you'd think.",
    suits: "Any business with a place people visit or call.",
    labels: {
      views: "Views",
      clicks: "Taps (call, directions, website)",
    },
    whereToLook: "Apple Business Connect, Insights.",
    improve: [
      "Claim each location and match the name, address and phone to the Google profile exactly.",
      "Add photos, hours, and a link to the website. Add a Showcase if there's an offer.",
    ],
    link: "https://businessconnect.apple.com/",
  },
  {
    id: "marketplaces",
    name: "Marketplaces",
    group: "Marketplaces",
    blurb:
      "Amazon, Flipkart, Meesho, JioMart and the quick-commerce apps have their own search. Most buyers start there, not on Google.",
    suits: "Packaged goods, food, gifting and anything bought by habit.",
    labels: {
      views: "Product page views",
      clicks: "Orders",
      items: "Live listings",
      issues: "Listings with problems",
    },
    whereToLook:
      "Each seller dashboard's business or traffic report. Add the numbers across marketplaces together.",
    improve: [
      "Put the main search phrase in the title, and use every bullet for something a buyer asks.",
      "Reviews and photos decide the rank. Ask each buyer for a review through the platform's own flow.",
      "Check each listing's search terms and fix suppressed or incomplete listings first.",
    ],
  },
  {
    id: "directories",
    name: "Business directories",
    group: "Local and listings",
    blurb:
      "Justdial, IndiaMART, Sulekha and similar. They still send enquiries in India, and the listings back up the address Google has.",
    suits: "Local services, suppliers and manufacturers.",
    labels: {
      views: "Listing views",
      clicks: "Enquiries",
      items: "Listings live",
    },
    whereToLook:
      "Each directory's dashboard. Add the numbers across directories together.",
    improve: [
      "Use the exact same name, address and phone on every listing. The Citations tab in Local tracks this.",
      "Pick the real categories, add photos and the website link, and reply to enquiries within the hour.",
    ],
  },
];

export const CHANNEL_BY_ID = new Map(CHANNELS.map((c) => [c.id, c]));

export type Profile = {
  channel: ChannelId;
  status: ChannelStatus;
  account: string | null;
  note: string | null;
};

export type Entry = {
  channel: ChannelId;
  /** First of the month, as YYYY-MM. */
  month: string;
  views: number | null;
  clicks: number | null;
  items: number | null;
  issues: number | null;
};

export const isMonth = (value: string): boolean =>
  /^\d{4}-(0[1-9]|1[0-2])$/.test(value);

export function monthOf(date: Date): string {
  return date.toISOString().slice(0, 7);
}

export function previousMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 2, 1));
  return monthOf(d);
}

export type MonthChange = { current: number; previous: number; pct: number };

/** This month against last, or null when either is missing or last was zero. */
export function changeOf(
  entries: Entry[],
  channel: ChannelId,
  field: Field,
  month: string,
): MonthChange | null {
  const pick = (m: string) =>
    entries.find((e) => e.channel === channel && e.month === m)?.[field] ??
    null;
  const current = pick(month);
  const previous = pick(previousMonth(month));
  if (current === null || previous === null || previous === 0) return null;
  return {
    current,
    previous,
    pct: Math.round(((current - previous) / previous) * 100),
  };
}

export type Next = {
  key: string;
  channel: ChannelId;
  title: string;
  detail: string;
  /** 0 to 100, higher first. */
  priority: number;
};

const DROP_PCT = -25;
const MIN_CLICKS_FOR_DROP = 20;
const LOW_CTR = 0.01;
const MIN_VIEWS_FOR_CTR = 1000;

function latest(entries: Entry[], channel: ChannelId): Entry | null {
  const mine = sort(
    entries.filter((e) => e.channel === channel),
    (a, b) => b.month.localeCompare(a.month),
  );
  return mine[0] ?? null;
}

/** What to do next across every channel, best first. */
export function nextSteps(input: {
  profiles: Profile[];
  entries: Entry[];
  month: string;
}): Next[] {
  const { profiles, entries, month } = input;
  const out: Next[] = [];
  const profileOf = (id: ChannelId): Profile =>
    profiles.find((p) => p.channel === id) ?? {
      channel: id,
      status: "not_started",
      account: null,
      note: null,
    };
  for (const channel of CHANNELS) {
    const profile = profileOf(channel.id);
    if (profile.status === "not_needed") continue;
    if (profile.status === "not_started") {
      out.push({
        key: `${channel.id}:start`,
        channel: channel.id,
        title: `Set up ${channel.name}`,
        detail: `${channel.blurb} ${channel.improve[0]}`,
        priority: channel.id === "google_merchant" ? 80 : 50,
      });
      continue;
    }
    if (profile.status === "setting_up") {
      out.push({
        key: `${channel.id}:finish`,
        channel: channel.id,
        title: `Finish setting up ${channel.name}`,
        detail: channel.improve[0] ?? channel.blurb,
        priority: 60,
      });
      continue;
    }
    const last = latest(entries, channel.id);
    if (!last || last.month < previousMonth(month)) {
      out.push({
        key: `${channel.id}:numbers`,
        channel: channel.id,
        title: `Add ${channel.name} numbers for ${previousMonth(month)}`,
        detail: `Without a month's numbers there's no way to tell if it's working. ${channel.whereToLook}`,
        priority: 45,
      });
      continue;
    }
    if ((last.issues ?? 0) > 0) {
      out.push({
        key: `${channel.id}:issues`,
        channel: channel.id,
        title: `Fix ${last.issues} ${channel.labels.issues?.toLowerCase() ?? "items with issues"} on ${channel.name}`,
        detail:
          "Items with problems don't show. Open the diagnostics list, fix the most common reason first, and re-check next month.",
        priority: Math.min(90, 70 + Math.min(20, last.issues ?? 0)),
      });
    }
    const drop = changeOf(entries, channel.id, "clicks", last.month);
    if (drop && drop.pct <= DROP_PCT && drop.previous >= MIN_CLICKS_FOR_DROP) {
      out.push({
        key: `${channel.id}:drop`,
        channel: channel.id,
        title: `${channel.name} clicks fell ${Math.abs(drop.pct)}%`,
        detail: `${drop.previous} clicks became ${drop.current}. Check for new product or listing issues, a changed feed, or lost approvals before blaming demand.`,
        priority: 75,
      });
    }
    if (
      last.views !== null &&
      last.clicks !== null &&
      last.views >= MIN_VIEWS_FOR_CTR &&
      last.clicks / last.views < LOW_CTR
    ) {
      out.push({
        key: `${channel.id}:ctr`,
        channel: channel.id,
        title: `${channel.name} gets seen but rarely clicked`,
        detail:
          "Under 1 in 100 views turns into a click. Better main images and clearer titles are the usual fix.",
        priority: 55,
      });
    }
  }
  const google = latest(entries, "google_merchant");
  const bing = latest(entries, "bing_merchant");
  if (
    google?.items &&
    bing?.items !== null &&
    bing?.items !== undefined &&
    bing.items < google.items * 0.5
  ) {
    out.push({
      key: "bing_merchant:fewer",
      channel: "bing_merchant",
      title: "Bing has far fewer products than Google",
      detail: `${bing.items} against ${google.items}. Import the Google feed into Bing Merchant Center so both match.`,
      priority: 65,
    });
  }
  return sort(out, (a, b) => b.priority - a.priority);
}
