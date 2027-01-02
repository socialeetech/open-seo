import { z } from "zod";
import type { Audience } from "./audience";
import type { Unit } from "./unit";

// The shapes the conversion diagnosis works on. Everything in this folder is
// pure: the server reads the facts, these rules turn them into causes.

export const SITE_TYPES = ["ecommerce", "leads"] as const;
export type SiteType = (typeof SITE_TYPES)[number];

/** Where in a visit people are lost. */
export const STAGES = ["measure", "arrive", "look", "decide", "act"] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_LABEL: Record<Stage, string> = {
  measure: "Tracking",
  arrive: "Wrong match",
  look: "Losing interest",
  decide: "Not convinced",
  act: "Can't finish",
};

export type Cause = {
  id: string;
  stage: Stage;
  title: string;
  detail: string;
  evidence: string[];
  fixes: string[];
  /** The page it is about, or null for the whole site. */
  url: string | null;
  /** Conversions lost in the period, where the numbers allow an estimate. */
  lost: number | null;
  /** strong: measured here. likely: points one way. check: worth a look. */
  confidence: "strong" | "likely" | "check";
};

export type Counts = { sessions: number; conversions: number };

/** One landing page from one traffic source. */
export type Cell = Counts & {
  page: string;
  source: string;
  engaged: number;
  /** Visits that took the step before converting: a cart, or a form. */
  micro: number;
};

export type FunnelStep = {
  event: string;
  label: string;
  /** Visits that reached it, in total and per device. */
  total: number;
  mobile: number;
  desktop: number;
  /** The same count over the period before. */
  previous: number;
};

export type PaidRow = Counts & {
  /** What was searched, or the campaign's name. */
  name: string;
  page: string;
  engaged: number;
};

export type ProductRow = {
  name: string;
  id: string;
  views: number;
  carts: number;
  purchases: number;
  price: number | null;
  /** What others charge for the same product, from Merchant Center. */
  marketPrice: number | null;
  currency: string | null;
};

/** What Clarity saw on one page, as shares of visits. */
export type Behaviour = {
  page: string;
  sessions: number;
  dead: number;
  rage: number;
  quickBack: number;
  scriptError: number;
  scrollDepth: number | null;
};

/** One source's visits through the funnel, and what they spent. */
export type SourceFunnel = {
  source: string;
  sessions: number;
  engaged: number;
  steps: number[];
  revenue: number;
};

export type SiteFacts = {
  siteType: SiteType;
  days: number;
  audience: Audience;
  /** What pages and sources are judged by. Sales, when there are enough. */
  unit: Unit;
  sourceFunnels: SourceFunnel[];
  /** Checkouts started in the visits that were left out. */
  removedCheckouts: number;
  /** utm values of ads Analytics takes for free traffic, with their visits. */
  mislabelledAds: Array<{ name: string; sessions: number }>;
  /** What counts as a conversion. */
  goals: string[];
  /** Key events that fire on nearly every visit, so they say nothing. */
  emptyGoals: string[];
  steps: FunnelStep[];
  cells: Cell[];
  browsers: Array<Counts & { browser: string; device: string }>;
  adQueries: PaidRow[];
  campaigns: PaidRow[];
  products: ProductRow[];
  searches: Array<{ term: string; count: number }>;
  forms: Array<{ page: string; starts: number; submits: number }>;
  behaviour: Behaviour[];
  slowPages: Array<{ page: string; lcpMs: number }>;
};

export const SIGNALS = [
  "free_delivery",
  "delivery_time",
  "returns",
  "cash_on_delivery",
  "instalments",
  "warranty",
  "discount",
  "reviews",
  "testimonials",
  "proof",
  "faq",
  "video",
  "chat",
  "phone",
  "trial",
  "secure_payment",
] as const;
export type Signal = (typeof SIGNALS)[number];

export const SIGNAL_LABEL: Record<Signal, string> = {
  free_delivery: "free delivery",
  delivery_time: "a delivery time",
  returns: "returns or refunds",
  cash_on_delivery: "cash on delivery",
  instalments: "pay in instalments",
  warranty: "a warranty or guarantee",
  discount: "a discount or offer",
  reviews: "reviews or ratings",
  testimonials: "customer stories",
  proof: "proof such as years, clients or awards",
  faq: "answers to common questions",
  video: "a video",
  chat: "chat or WhatsApp",
  phone: "a phone number to tap",
  trial: "a free trial, demo or consultation",
  secure_payment: "secure payment or payment options",
};

/** What one live page offers. Saved for rivals, so it is checked on the way
 *  back out of the database. */
export const pageReadSchema = z.object({
  url: z.string(),
  title: z.string(),
  heading: z.string(),
  kind: z.enum(["home", "product", "collection", "article", "other"]),
  price: z.number().nullable(),
  wasPrice: z.number().nullable(),
  currency: z.string().nullable(),
  inStock: z.boolean().nullable(),
  rating: z.number().nullable(),
  reviews: z.number().nullable(),
  signals: z.array(z.enum(SIGNALS)),
  /** Prices written on the page, when it doesn't state one for machines. */
  pricesSeen: z.array(z.string()),
  /** Fields a person has to fill in the longest form, or null without one. */
  formFields: z.number().nullable(),
  buttons: z.array(z.string()),
  sections: z.array(z.string()),
  /** The first words on the page: what people read before scrolling. */
  opening: z.string(),
  words: z.number(),
  /** Choices to make before a product can go in the cart, such as size. */
  choices: z.number().default(0),
  /** It promises free delivery and also says delivery is added at checkout. */
  deliveryUnclear: z.boolean().default(false),
});
export type PageRead = z.infer<typeof pageReadSchema>;
