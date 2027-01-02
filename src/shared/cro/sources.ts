// Names a visit's source the way a marketer would. Analytics' own channels go
// by the exact utm_medium, so an ad tagged "metaads" counts as organic social
// there, and spend looks like free traffic.

const META =
  /^(ig|fb|facebook|instagram|meta|threads|fb-insta|facebook-instagram)([^a-z]|$)/i;
const PLACEMENT =
  /^(instagram|facebook)_(feed|reels|stories|explore|mobile|right|desktop|marketplace|search|profile|instream)/i;
const AD_MEDIUM = /(^|[^a-z])(meta|google|fb|ig)?ads?([^a-z]|$)|sponsored/i;
/** The mediums Analytics itself treats as paid. */
const PAID_MEDIUM = /^(.*cp.*|ppc|retargeting|paid.*)$/i;
const STAFF =
  /^(admin\.shopify\.com|shopify\.com|.*\.myshopify\.com|adsmanager\.facebook\.com|business\.facebook\.com|tagassistant\.google\.com|.*wp-admin.*)$/i;
const SEARCH =
  /^(bing|duckduckgo|yahoo|ecosia|brave|search\.brave|yandex|baidu)/i;
const AI = /chatgpt|openai|gemini|perplexity|claude\.ai|copilot/i;
const SOCIAL =
  /facebook|instagram|pinterest|youtube|linkedin|t\.co|twitter|reddit|quora|threads/i;
const MESSAGES = /whatsapp|what's app|^wa$|wl\.co|klaviyo|mail|sms|telegram/i;

/** Visits by the people who run the site. */
export const TEAM = "Your team";

const split = (sourceMedium: string) => {
  const [source = "", medium = ""] = sourceMedium.split(" / ");
  return { source: source.trim(), medium: medium.trim() };
};

const isAd = (medium: string) =>
  PAID_MEDIUM.test(medium) || PLACEMENT.test(medium) || AD_MEDIUM.test(medium);

export function sourceName(sourceMedium: string): string {
  const { source, medium } = split(sourceMedium);
  if (source === "(direct)") return "Direct";
  if (source === "" || source.startsWith("(")) return "Unknown";
  if (STAFF.test(source)) return TEAM;
  if (isAd(medium)) {
    if (META.test(source) || /meta/i.test(medium)) return "Meta ads";
    if (/^google/i.test(source)) return "Google Ads";
    return "Other ads";
  }
  if (/^ai/i.test(medium) || AI.test(source)) return "AI assistants";
  if (/^google/i.test(source))
    return medium === "organic" ? "Google search" : "Google listings";
  if (SEARCH.test(source)) return "Other search";
  if (MESSAGES.test(source) || /^(e-?mail|sms)/i.test(medium))
    return "Messages and email";
  if (META.test(source) || SOCIAL.test(source) || /social/i.test(medium))
    return "Social";
  return "Other sites";
}

/** An ad whose tag makes Analytics count it as free traffic. */
export const isMislabelledAd = (sourceMedium: string) => {
  const { medium } = split(sourceMedium);
  return sourceName(sourceMedium).endsWith("ads") && !PAID_MEDIUM.test(medium);
};
