// Name, address and phone: does the profile say the same thing as the website
// and the listings the team has logged? Pure string work, no network.

import type { CitationShown } from "./scoreTypes";
import { phoneKey, words } from "./text";
import type { GbpLocation } from "./types";

export type NapComparison = {
  source: string;
  field: "name" | "address" | "phone";
  ok: boolean;
  /** What the other place shows, when it differs. */
  shown: string | null;
};

const MIN_ADDRESS_MATCH = 0.6;

function squash(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** The visible text of a page, with tel: links kept since they hold the phone. */
export function pageText(html: string): string {
  const tel = [...html.matchAll(/href=["']tel:([^"']+)["']/gi)].map(
    (m) => m[1],
  );
  const body = html
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&amp;/g, "&");
  return `${body} ${tel.join(" ")}`.replace(/\s+/g, " ");
}

/** Shared address words over the shorter side, so "12 MG Road, Ahmedabad" still matches the full one. */
function addressOverlap(address: string, other: string): number {
  const want = new Set(words(address));
  const have = new Set(words(other));
  const smaller = Math.min(want.size, have.size);
  if (smaller === 0) return 1;
  let shared = 0;
  for (const w of want) if (have.has(w)) shared += 1;
  return shared / smaller;
}

function onWebsite(location: GbpLocation, text: string): NapComparison[] {
  const out: NapComparison[] = [];
  out.push({
    source: "Website",
    field: "name",
    ok: squash(text).includes(squash(location.title)),
    shown: null,
  });
  const phone = phoneKey(location.phone);
  if (phone)
    out.push({
      source: "Website",
      field: "phone",
      ok: text.replace(/\D/g, "").includes(phone),
      shown: null,
    });
  if (location.address)
    out.push({
      source: "Website",
      field: "address",
      ok: addressOverlap(location.address, text) >= MIN_ADDRESS_MATCH,
      shown: null,
    });
  return out;
}

function inListing(
  location: GbpLocation,
  listing: CitationShown,
): NapComparison[] {
  const out: NapComparison[] = [];
  const source = listing.directory;
  if (listing.nameShown) {
    const a = squash(listing.nameShown);
    const b = squash(location.title);
    out.push({
      source,
      field: "name",
      ok: a.includes(b) || b.includes(a),
      shown: listing.nameShown,
    });
  }
  const phone = phoneKey(location.phone);
  const theirs = phoneKey(listing.phoneShown);
  if (phone && theirs)
    out.push({
      source,
      field: "phone",
      ok: phone === theirs,
      shown: listing.phoneShown,
    });
  if (location.address && listing.addressShown)
    out.push({
      source,
      field: "address",
      ok:
        addressOverlap(location.address, listing.addressShown) >=
        MIN_ADDRESS_MATCH,
      shown: listing.addressShown,
    });
  return out;
}

export function compareNap(
  location: GbpLocation,
  siteText: string | null,
  citations: CitationShown[],
): NapComparison[] {
  return [
    ...(siteText ? onWebsite(location, siteText) : []),
    ...citations
      .filter((c) => c.status === "listed" || c.status === "claimed")
      .flatMap((c) => inListing(location, c)),
  ];
}
