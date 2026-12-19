// Filters and date reading for the one-page Analytics reports. Pure, so they
// can be tested without a database.

const stringIn = (fieldName: string, values: string[]) => ({
  filter: { fieldName, inListFilter: { values } },
});

export const dimensionEquals = (fieldName: string, value: string) => ({
  filter: { fieldName, stringFilter: { matchType: "EXACT", value } },
});

export const allOf = (...expressions: unknown[]) => ({
  andGroup: { expressions },
});

/** Analytics writes a page's path with or without the trailing slash and the
 *  site with or without www, so every spelling is accepted. */
export function pageFilter(
  pathField: string,
  url: string,
  extra: unknown[] = [],
) {
  const parsed = new URL(url);
  const path = parsed.pathname;
  const bare = path.length > 1 ? path.replace(/\/+$/, "") : path;
  const paths = [...new Set([path, bare, `${bare}/`])];
  const host = parsed.hostname.replace(/^www\./, "");
  return allOf(
    stringIn(pathField, paths),
    stringIn("hostName", [host, `www.${host}`]),
    ...extra,
  );
}

/** GA4's "20261201" as "2026-12-01". */
export function isoFromGaDate(value: string | number | null): string | null {
  const text = String(value ?? "");
  return /^\d{8}$/.test(text)
    ? `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6)}`
    : null;
}

/** Several pages at once, for a group of test pages. Every spelling of each
 *  path and both hosts are accepted. */
export function pagesFilter(pathField: string, urls: string[]) {
  const paths = new Set<string>();
  const hosts = new Set<string>();
  for (const url of urls) {
    const parsed = new URL(url);
    const bare =
      parsed.pathname.length > 1
        ? parsed.pathname.replace(/\/+$/, "")
        : parsed.pathname;
    paths.add(parsed.pathname);
    paths.add(bare);
    paths.add(`${bare}/`);
    const host = parsed.hostname.replace(/^www\./, "");
    hosts.add(host);
    hosts.add(`www.${host}`);
  }
  return allOf(
    stringIn(pathField, [...paths]),
    stringIn("hostName", [...hosts]),
  );
}
