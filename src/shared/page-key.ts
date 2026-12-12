// One spelling per page, so WordPress, Search Console and GA4 line up.

/** host + path, lower-cased, no "www.", query, hash or trailing slash. */
export function pageKey(input: string, fallbackHost?: string): string | null {
  try {
    const url = new URL(
      input,
      fallbackHost ? `https://${fallbackHost}` : undefined,
    );
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    const path = url.pathname.toLowerCase().replace(/\/+$/, "") || "/";
    return `${host}${path}`;
  } catch {
    return null;
  }
}
