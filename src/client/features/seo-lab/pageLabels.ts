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
