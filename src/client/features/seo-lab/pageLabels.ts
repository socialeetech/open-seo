// Plain-words labels for the Pages view.

export const FLAG_LABELS = {
  no_meta_description: "No meta description",
  meta_description_long: "Meta description over 160 characters",
  seo_title_long: "SEO title over 60 characters",
  noindex: "Set to noindex",
  canonical_elsewhere: "Canonical points to another URL",
  images_missing_alt: "Images missing alt text",
} as const;

export type FlagKey = keyof typeof FLAG_LABELS;

export function isFlagKey(value: string): value is FlagKey {
  return value in FLAG_LABELS;
}

/** 84 -> "1m 24s". null when GA4 had nobody active on the page. */
export function formatSeconds(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return "-";
  const whole = Math.round(seconds);
  if (whole < 60) return `${whole}s`;
  return `${Math.floor(whole / 60)}m ${String(whole % 60).padStart(2, "0")}s`;
}

export function pathOf(url: string): string {
  try {
    const { pathname } = new URL(url);
    return pathname === "" ? "/" : pathname;
  } catch {
    return url;
  }
}

export const CAVEAT_LABELS = {
  thin_traffic: "Little traffic before the edit, so percentages swing a lot",
  edited_again: "Edited more than once in this window",
  site_wide_change: "A site-wide change landed in this window",
} as const;

/** +12.4 -> "+12 pts", null -> "-". */
export function formatPoints(value: number | null | undefined): string {
  if (value === null || value === undefined) return "-";
  const rounded = Math.round(value);
  return `${rounded > 0 ? "+" : ""}${rounded} pts`;
}

export const ROLE_LABELS = {
  home: "Home",
  hub: "Hub",
  support: "Supports a hub",
  orphan: "Orphan",
  dead_end: "Dead end",
  standalone: "Standalone",
} as const;

export const ROLE_HELP = {
  home: "The front page.",
  hub: "Among the most linked-to pages on the site and links on to three or more. Likely a pillar page.",
  support: "Links to a hub, so it feeds the pillar.",
  orphan:
    "No page links to it. Crawlers and readers can only find it from the sitemap.",
  dead_end:
    "Gets links but links to nothing, so readers have nowhere to go next.",
  standalone: "Linked, but not connected to a hub.",
} as const;

export const ROLE_COLORS = {
  home: "#111827",
  hub: "#2563eb",
  support: "#60a5fa",
  orphan: "#dc2626",
  dead_end: "#f59e0b",
  standalone: "#94a3b8",
} as const;

export type RoleKey = keyof typeof ROLE_LABELS;

export const ROLE_ORDER: RoleKey[] = [
  "home",
  "hub",
  "support",
  "standalone",
  "dead_end",
  "orphan",
];
