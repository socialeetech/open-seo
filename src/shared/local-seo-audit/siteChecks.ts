// Free checks on the business's own website, read from its homepage HTML.
// None of this needs an API: a plain fetch and some pattern matching. Each
// finding uses the same shape as the rank findings, so the page can show them
// in one list.

import type { Basis, Finding, Severity } from "./types";

export type SiteInput = {
  html: string;
  businessName: string;
  address: string | null;
  keywords: string[];
};

const STOP = new Set([
  "the",
  "and",
  "for",
  "near",
  "best",
  "top",
  "road",
  "street",
  "india",
  "floor",
  "opp",
  "nr",
]);
const MIN_ADDRESS_MATCH = 0.6;
const LOCAL_TYPES =
  /(LocalBusiness|Store|Restaurant|ProfessionalService|MarketingAgency|Organization|Service|Dentist|Physician|AutoRepair|HomeAndConstructionBusiness|FinancialService|RealEstateAgent|LegalService|HealthAndBeautyBusiness|FoodEstablishment)/i;

function strip(html: string): string {
  return html
    .replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/&#?\w+;/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function words(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 3 && !STOP.has(w));
}

function tagText(html: string, tag: string): string[] {
  return [
    ...html.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "gi")),
  ]
    .map((m) => strip(m[1] ?? ""))
    .filter(Boolean);
}

function jsonLdBlocks(html: string): unknown[] {
  const out: unknown[] = [];
  for (const m of html.matchAll(
    /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    try {
      out.push(JSON.parse((m[1] ?? "").trim()));
    } catch {
      // A broken block is itself a finding below.
      out.push(null);
    }
  }
  return out;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function flatten(node: unknown, into: Record<string, unknown>[]) {
  if (Array.isArray(node)) {
    for (const item of node) flatten(item, into);
  } else if (isRecord(node)) {
    into.push(node);
    if (node["@graph"]) flatten(node["@graph"], into);
  }
}

function typeNames(record: Record<string, unknown>): string[] {
  const t = record["@type"];
  if (typeof t === "string") return [t];
  if (Array.isArray(t))
    return t.filter((x): x is string => typeof x === "string");
  return [];
}

function find(
  id: string,
  [severity, basis]: [Severity, Basis],
  title: string,
  evidence: string,
  steps: string[],
): Finding {
  return { id, severity, basis, keyword: null, title, evidence, steps };
}

export function checkSite(input: SiteInput): Finding[] {
  const { html } = input;
  const out: Finding[] = [];
  const text = strip(html);
  const title = tagText(html, "title")[0] ?? "";
  const h1s = tagText(html, "h1");
  const metaDesc =
    /<meta\b[^>]*name\s*=\s*["']description["'][^>]*content\s*=\s*["']([^"']*)["']/i.exec(
      html,
    )?.[1] ?? "";

  const blocks = jsonLdBlocks(html);
  const records: Record<string, unknown>[] = [];
  for (const block of blocks) flatten(block, records);
  const broken = blocks.some((b) => b === null);
  const local = records.find((r) =>
    typeNames(r).some((t) => LOCAL_TYPES.test(t)),
  );
  const hasLocalBusiness = records.some((r) =>
    typeNames(r).some((t) => t !== "Organization" && LOCAL_TYPES.test(t)),
  );

  if (broken) {
    out.push(
      find(
        "site:schema_broken",
        ["medium", "google"],
        "A structured data block on your homepage can't be read",
        "One JSON-LD block failed to parse, so Google may ignore it.",
        [
          "Run the page through Google's Rich Results Test and fix the syntax error.",
        ],
      ),
    );
  }
  if (!hasLocalBusiness) {
    out.push(
      find(
        "site:no_localbusiness",
        ["medium", "google"],
        "No LocalBusiness structured data on the homepage",
        local
          ? "Only generic Organization markup was found."
          : "No JSON-LD describing the business was found.",
        [
          "Add LocalBusiness (or a closer subtype) JSON-LD with name, address, telephone, geo coordinates, opening hours and sameAs links.",
          "Make the name, address and phone match your Google profile exactly. Google uses structured data to understand the page, it isn't a ranking boost on its own.",
        ],
      ),
    );
  } else if (local) {
    const missing = [
      "address",
      "telephone",
      "geo",
      "openingHoursSpecification",
      "sameAs",
    ].filter(
      (k) =>
        !(k in local) &&
        !(k === "openingHoursSpecification" && "openingHours" in local),
    );
    if (missing.length) {
      out.push(
        find(
          "site:schema_gaps",
          ["low", "practice"],
          "LocalBusiness markup is missing fields",
          `Missing: ${missing.join(", ")}.`,
          [
            "Fill these in so the markup matches what is on your Google profile.",
          ],
        ),
      );
    }
  }

  const nameWords = words(input.businessName);
  const nameHits = nameWords.filter((w) => text.includes(w)).length;
  if (nameWords.length && nameHits / nameWords.length < 1) {
    out.push(
      find(
        "site:no_name",
        ["medium", "practice"],
        "Business name isn't consistent on the homepage",
        `Only ${nameHits} of ${nameWords.length} words of "${input.businessName}" appear in the page text.`,
        [
          "Use the business name exactly as on your Google profile in the header, footer and contact details.",
        ],
      ),
    );
  }

  if (input.address) {
    const addrWords = [...new Set(words(input.address))];
    const hits = addrWords.filter((w) => text.includes(w)).length;
    if (addrWords.length && hits / addrWords.length < MIN_ADDRESS_MATCH) {
      out.push(
        find(
          "site:address",
          ["high", "practice"],
          "The address on your listing isn't clearly on your homepage",
          `${hits} of ${addrWords.length} address words from your listing appear in the page text.`,
          [
            "Put the full address on the homepage or a contact page linked from it, written the same way as on the Google profile.",
            "Consistent name, address and phone across your site and listings helps Google trust the profile.",
          ],
        ),
      );
    }
    const places = input.address
      .split(",")
      .slice(1)
      .map((p) => p.trim().toLowerCase())
      .filter((p) => p.length >= 3 && !/^\d+$/.test(p));
    const headline = `${title} ${h1s.join(" ")} ${metaDesc}`.toLowerCase();
    if (
      places.length &&
      !places.some((p) => headline.includes(p.split(" ")[0] ?? p))
    ) {
      out.push(
        find(
          "site:place_in_title",
          ["medium", "practice"],
          "Your city isn't in the homepage title, heading or description",
          "None of the place names from your address appear in them.",
          [
            "Add your city to the title tag and the main heading, for example: the service you offer, the city and the brand.",
          ],
        ),
      );
    }
  }

  if (
    !/<iframe\b[^>]*src\s*=\s*["'][^"']*(google\.com\/maps|maps\.google|maps\.app\.goo\.gl)/i.test(
      html,
    )
  ) {
    out.push(
      find(
        "site:no_map",
        ["low", "practice"],
        "No Google Map on the homepage",
        "No embedded Google Maps iframe was found.",
        [
          "Embed your Google Maps listing on the contact or location page so the site and profile point at the same place.",
        ],
      ),
    );
  }
  if (!/href\s*=\s*["']tel:/i.test(html)) {
    out.push(
      find(
        "site:no_tel",
        ["low", "practice"],
        "No tap-to-call phone link",
        "No tel: link was found on the homepage.",
        [
          "Make the phone number a tel: link. Most local searches happen on phones.",
        ],
      ),
    );
  }
  if (
    !/(g\.page|maps\.app\.goo\.gl|google\.com\/maps\/place|g\.co\/kgs|business\.google\.com)/i.test(
      html,
    )
  ) {
    out.push(
      find(
        "site:no_profile_link",
        ["low", "practice"],
        "The website doesn't link to the Google profile",
        "No link to the Google Business Profile or Maps listing was found.",
        [
          "Link to your Google Maps listing from the contact page and in the sameAs markup.",
        ],
      ),
    );
  }

  if (!title) {
    out.push(
      find(
        "site:no_title",
        ["high", "google"],
        "Homepage has no title tag",
        "No <title> was found.",
        ["Add a title that says what you do and where."],
      ),
    );
  }
  if (!metaDesc) {
    out.push(
      find(
        "site:no_desc",
        ["low", "practice"],
        "Homepage has no meta description",
        "No meta description was found.",
        ["Write one that says what you do, where, and how to reach you."],
      ),
    );
  }
  if (h1s.length !== 1) {
    out.push(
      find(
        "site:h1",
        ["low", "practice"],
        h1s.length === 0
          ? "Homepage has no H1"
          : `Homepage has ${h1s.length} H1 headings`,
        "A single clear main heading helps both people and search engines.",
        ["Use one H1 that names the service and the place."],
      ),
    );
  }

  const covered = `${title} ${h1s.join(" ")}`.toLowerCase();
  for (const keyword of input.keywords) {
    const kw = words(keyword);
    if (!kw.length) continue;
    const inHead = kw.filter((w) => covered.includes(w)).length;
    const inBody = kw.filter((w) => text.includes(w)).length;
    if (inBody < kw.length) {
      out.push({
        id: `site:keyword_body:${keyword}`,
        severity: "high",
        basis: "google",
        keyword,
        title: `Homepage doesn't use all the words in "${keyword}"`,
        evidence: `${inBody} of ${kw.length} words from the keyword appear on the homepage. Relevance is the first of Google's three local factors.`,
        steps: [
          "Say plainly what the business does in words searchers use, on the homepage or a dedicated page for this service.",
          "If this keyword needs its own page, build one and link to it from the profile.",
        ],
      });
    } else if (inHead < kw.length) {
      out.push({
        id: `site:keyword_head:${keyword}`,
        severity: "low",
        basis: "practice",
        keyword,
        title: `"${keyword}" isn't in the homepage title or H1`,
        evidence: `${inHead} of ${kw.length} words appear in the title and main heading.`,
        steps: [
          "Work the keyword into the title tag and the H1 if it describes the main thing you do.",
        ],
      });
    }
  }
  return out;
}
