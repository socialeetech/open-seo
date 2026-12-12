import {
  groupChange,
  normalizePageUrl,
  totalsForUrls,
  type GroupChange,
} from "@/server/features/seo-lab/services/experimentReadout";

// What happened to a page's search numbers after a WordPress edit, next to
// what happened to pages nobody touched over the same days. It lays out the
// numbers and the reasons to distrust them. It never says an edit "worked":
// that call is for a person, with the caveats in front of them.

export const IMPACT_WINDOW_DAYS = 14;
// Fewer after-days than this is too early to read anything into.
export const MIN_POST_DAYS = 7;
// A page this quiet before the edit moves by whole percents on a few clicks.
const THIN_IMPRESSIONS = 100;

type Row = {
  keys?: string[];
  clicks: number;
  impressions: number;
  position?: number;
};
type Change = { changeDate: string; url: string | null };
type Span = { startDate: string; endDate: string };

export type ImpactCaveat = "thin_traffic" | "edited_again" | "site_wide_change";

export type EditImpact = {
  url: string;
  editDate: string;
  summary: string;
  postDays: number;
  /** The full after-window has passed; otherwise it is still filling in. */
  complete: boolean;
  page: GroupChange;
  control: GroupChange | null;
  controlPages: number;
  /** Page minus untouched pages: percent points for clicks and impressions,
   *  positions for position (negative is a better ranking). */
  clicksVsControl: number | null;
  impressionsVsControl: number | null;
  positionVsControl: number | null;
  caveats: ImpactCaveat[];
};

const inSpan = (day: string, span: Span) =>
  day >= span.startDate && day <= span.endDate;

/** Pages with no logged change of their own anywhere in the span. */
export function untouchedUrls(
  allUrls: string[],
  changes: Change[],
  span: Span,
): string[] {
  const touched = new Set(
    changes
      .filter((c) => c.url !== null && inSpan(c.changeDate, span))
      .map((c) => normalizePageUrl(c.url ?? "")),
  );
  return allUrls.filter((url) => !touched.has(normalizePageUrl(url)));
}

function difference(a: number | null, b: number | null) {
  return a === null || b === null ? null : a - b;
}

export function readEdit(input: {
  edit: { url: string; editDate: string; summary: string };
  windows: { pre: Span; post: Span; postDays: number; complete: boolean };
  preRows: Row[];
  postRows: Row[];
  controlUrls: string[];
  changes: Change[];
}): EditImpact {
  const { edit, windows, preRows, postRows, controlUrls, changes } = input;
  const page = groupChange(
    totalsForUrls(preRows, [edit.url]),
    totalsForUrls(postRows, [edit.url]),
  );
  const control =
    controlUrls.length > 0
      ? groupChange(
          totalsForUrls(preRows, controlUrls),
          totalsForUrls(postRows, controlUrls),
        )
      : null;
  const span = {
    startDate: windows.pre.startDate,
    endDate: windows.post.endDate,
  };
  const key = normalizePageUrl(edit.url);
  const caveats: ImpactCaveat[] = [];
  if (page.pre.impressions < THIN_IMPRESSIONS) caveats.push("thin_traffic");
  if (
    changes.some(
      (c) =>
        c.url !== null &&
        normalizePageUrl(c.url) === key &&
        c.changeDate !== edit.editDate &&
        inSpan(c.changeDate, span),
    )
  ) {
    caveats.push("edited_again");
  }
  if (changes.some((c) => c.url === null && inSpan(c.changeDate, span))) {
    caveats.push("site_wide_change");
  }
  return {
    ...edit,
    postDays: windows.postDays,
    complete: windows.complete,
    page,
    control,
    controlPages: control?.pre.pages ?? 0,
    clicksVsControl: difference(page.clicksPct, control?.clicksPct ?? null),
    impressionsVsControl: difference(
      page.impressionsPct,
      control?.impressionsPct ?? null,
    ),
    positionVsControl: difference(
      page.positionDelta,
      control?.positionDelta ?? null,
    ),
    caveats,
  };
}
