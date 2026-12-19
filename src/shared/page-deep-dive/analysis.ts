import { expectedCtr } from "@/shared/seo-plan/ctr";

// What the numbers for one page add up to: the path from a search to a lead,
// what changed after each edit, and the plain-words findings. All of it is
// arithmetic on numbers already read; nothing here calls anything.

export type DayPoint = {
  date: string;
  clicks: number | null;
  impressions: number | null;
  views: number | null;
  landings: number | null;
};

export type FunnelStep = {
  key: "impressions" | "clicks" | "visits" | "engaged" | "leads";
  label: string;
  value: number;
  /** Share of the step before, or null for the first. */
  rate: number | null;
  rateLabel: string | null;
};

export type FunnelInput = {
  impressions: number | null;
  clicks: number | null;
  /** Visits that began on this page from organic search. */
  organicVisits: number | null;
  engagedVisits: number | null;
  leads: number | null;
};

export function buildFunnel(input: FunnelInput): FunnelStep[] {
  const steps: Array<Omit<FunnelStep, "rate"> & { from: string | null }> = [];
  const add = (
    key: FunnelStep["key"],
    label: string,
    value: number | null,
    from: string | null,
  ) => {
    if (value !== null)
      steps.push({ key, label, value, from, rateLabel: from });
  };
  add("impressions", "Shown in search", input.impressions, null);
  add("clicks", "Clicked", input.clicks, "of impressions");
  add("visits", "Arrived from search", input.organicVisits, "of clicks");
  add("engaged", "Stayed or did something", input.engagedVisits, "of visits");
  add("leads", "Became a lead", input.leads, "of engaged visits");
  return steps.map((step, index) => {
    const before = steps[index - 1];
    return {
      key: step.key,
      label: step.label,
      value: step.value,
      rate: before && before.value > 0 ? step.value / before.value : null,
      rateLabel: step.rateLabel,
    };
  });
}

export type PageChange = {
  date: string;
  label: string;
  scope: "page" | "site";
};

export type ChangeEffect = {
  date: string;
  label: string;
  scope: "page" | "site";
  days: number;
  clicksBefore: number;
  clicksAfter: number;
  impressionsBefore: number;
  impressionsAfter: number;
};

const sumOf = (days: DayPoint[], key: "clicks" | "impressions") =>
  days.reduce((total, day) => total + (day[key] ?? 0), 0);

/**
 * Clicks and impressions for the same number of days either side of each
 * change. A change needs that many days on both sides to be read; later ones
 * are left out until the data is there. This shows what happened, not why:
 * seasons, other edits and Google updates move the same lines.
 */
export function changeEffects(
  daily: DayPoint[],
  changes: PageChange[],
  windowDays = 14,
): ChangeEffect[] {
  const out: ChangeEffect[] = [];
  for (const change of changes) {
    const at = daily.findIndex((d) => d.date >= change.date);
    if (at < windowDays || at + windowDays > daily.length) continue;
    const before = daily.slice(at - windowDays, at);
    const after = daily.slice(at, at + windowDays);
    out.push({
      ...change,
      days: windowDays,
      clicksBefore: sumOf(before, "clicks"),
      clicksAfter: sumOf(after, "clicks"),
      impressionsBefore: sumOf(before, "impressions"),
      impressionsAfter: sumOf(after, "impressions"),
    });
  }
  return out;
}

export type Finding = {
  tone: "good" | "watch" | "fix";
  title: string;
  detail: string;
};

export type FindingInput = {
  position: number | null;
  impressions: number | null;
  clicks: number | null;
  organicVisits: number | null;
  organicEngagementRate: number | null;
  /** Average seconds a visit that began here lasted. */
  landingSeconds: number | null;
  /** Average seconds people spend on the page across all its views. */
  pageSeconds: number | null;
  views: number | null;
  landings: number | null;
  scrollRate: number | null;
  keyEvents: number | null;
  internalShare: number | null;
  topChannelShare: number | null;
  topChannel: string | null;
  deviceGap: {
    slow: string;
    seconds: number;
    best: string;
    bestSeconds: number;
  } | null;
};

const MIN_VIEWS = 100;
const pct = (value: number) => `${Math.round(value * 100)}%`;

export function findings(input: FindingInput): Finding[] {
  const out: Finding[] = [];
  const { impressions, clicks, position } = input;
  if (
    impressions !== null &&
    clicks !== null &&
    impressions >= 500 &&
    position !== null
  ) {
    const ctr = clicks / impressions;
    const expected = expectedCtr(position);
    if (ctr < expected * 0.6) {
      out.push({
        tone: "fix",
        title: "The page is seen but rarely clicked",
        detail: `${pct(ctr)} of people who see it click, where pages at position ${position.toFixed(1)} usually get about ${pct(expected)}. Rewrite the title and description so they promise what the page delivers.`,
      });
    }
  }
  if (
    clicks !== null &&
    input.organicVisits !== null &&
    clicks >= 30 &&
    input.organicVisits < clicks * 0.7
  ) {
    out.push({
      tone: "fix",
      title: "Clicks aren't turning into visits",
      detail: `Search Console counts ${clicks.toLocaleString()} clicks but Analytics only records ${input.organicVisits.toLocaleString()} visits starting here. People may be leaving before the page loads, or tracking may be missing on this page. Check its speed on mobile first.`,
    });
  }
  if (
    input.organicEngagementRate !== null &&
    (input.organicVisits ?? 0) >= 50
  ) {
    if (input.organicEngagementRate < 0.4) {
      out.push({
        tone: "fix",
        title: "Most visitors from search leave straight away",
        detail: `Only ${pct(input.organicEngagementRate)} of search visits stay or do anything. The top of the page probably doesn't answer what they searched for.`,
      });
    } else if (input.organicEngagementRate >= 0.65) {
      out.push({
        tone: "good",
        title: "Search visitors stay",
        detail: `${pct(input.organicEngagementRate)} of search visits stay or do something, so the page matches what people came for.`,
      });
    }
  }
  if (
    input.landingSeconds !== null &&
    input.pageSeconds !== null &&
    (input.landings ?? 0) >= 30 &&
    input.landingSeconds < 20 &&
    input.pageSeconds >= input.landingSeconds * 1.5
  ) {
    out.push({
      tone: "watch",
      title: "People who arrive here stay a short time",
      detail: `A visit that starts on this page lasts about ${Math.round(input.landingSeconds)}s, but people who reach it from another page stay ${Math.round(input.pageSeconds)}s. The page works better as a second step than as a first impression.`,
    });
  }
  if (
    input.scrollRate !== null &&
    (input.views ?? 0) >= MIN_VIEWS &&
    input.scrollRate < 0.2
  ) {
    out.push({
      tone: "watch",
      title: "Few people reach the bottom",
      detail: `Only ${pct(input.scrollRate)} of views scroll to the end. Put the most important point, proof and call to action higher up.`,
    });
  }
  if (
    input.internalShare !== null &&
    (input.views ?? 0) >= MIN_VIEWS &&
    input.internalShare < 0.1
  ) {
    out.push({
      tone: "watch",
      title: "Your own pages send it almost no visitors",
      detail: `Only ${pct(input.internalShare)} of its views come from other pages on your site. Link to it from the pages in the list below that already get the most traffic.`,
    });
  }
  if (
    input.topChannelShare !== null &&
    input.topChannelShare >= 0.8 &&
    (input.views ?? 0) >= MIN_VIEWS
  ) {
    out.push({
      tone: "watch",
      title: `Almost all visits depend on ${input.topChannel ?? "one source"}`,
      detail: `${pct(input.topChannelShare)} of arrivals come from ${input.topChannel ?? "one source"}. A change there would hit this page hard, so open a second route (internal links, a newsletter mention, a post).`,
    });
  }
  if (input.deviceGap) {
    const { slow, seconds, best, bestSeconds } = input.deviceGap;
    out.push({
      tone: "watch",
      title: `The page works worse on ${slow}`,
      detail: `People on ${slow} spend ${Math.round(seconds)}s against ${Math.round(bestSeconds)}s on ${best}. Open the page on ${slow} and look for layout, speed or pop-up problems.`,
    });
  }
  if ((input.keyEvents ?? -1) === 0 && (input.views ?? 0) >= MIN_VIEWS) {
    out.push({
      tone: "fix",
      title: "Visits, but no leads",
      detail:
        "No key events were recorded on this page. Add a clear next step (form, call, booking) and make sure it is marked as a key event in Analytics.",
    });
  }
  return out;
}

export type SearchDay = { date: string; clicks: number; impressions: number };
export type VisitDay = { date: string; views: number; landings: number };

const DAY = 86_400_000;
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** One row per calendar day, so quiet days show as zero. Days past the last
 *  one a source has reported stay empty: that data hasn't arrived yet. */
const latest = (dates: string[]) => dates.reduce((a, b) => (a > b ? a : b), "");
const earliest = (dates: string[]) =>
  dates.reduce((a, b) => (a === "" || b < a ? b : a), "");

export function mergeDays(search: SearchDay[], visits: VisitDay[]): DayPoint[] {
  const dates = [...search.map((d) => d.date), ...visits.map((d) => d.date)];
  if (dates.length === 0) return [];
  const first = earliest(dates);
  const last = latest(dates);
  const lastSearch = latest(search.map((d) => d.date));
  const lastVisit = latest(visits.map((d) => d.date));
  const s = new Map(search.map((d) => [d.date, d]));
  const v = new Map(visits.map((d) => [d.date, d]));
  const out: DayPoint[] = [];
  for (
    let ms = Date.parse(`${first}T00:00:00Z`);
    isoDay(ms) <= last;
    ms += DAY
  ) {
    const date = isoDay(ms);
    const hasSearch = search.length > 0 && date <= lastSearch;
    const hasVisit = visits.length > 0 && date <= lastVisit;
    out.push({
      date,
      clicks: hasSearch ? (s.get(date)?.clicks ?? 0) : null,
      impressions: hasSearch ? (s.get(date)?.impressions ?? 0) : null,
      views: hasVisit ? (v.get(date)?.views ?? 0) : null,
      landings: hasVisit ? (v.get(date)?.landings ?? 0) : null,
    });
  }
  return out;
}
