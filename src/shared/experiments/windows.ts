// Date windows for an experiment. Days are "YYYY-MM-DD" strings.

const DAY_MS = 24 * 60 * 60 * 1000;

export function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

export function spanDays(from: string, to: string): number {
  return (
    Math.round(
      (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
        DAY_MS,
    ) + 1
  );
}

export type DayRange = { start: string; end: string };

export function inRange(day: string, range: DayRange): boolean {
  return day >= range.start && day <= range.end;
}

/** The windowDays before the change went live: the line every later number is
 *  read against. Frozen the day the clock starts. */
export function baselineRange(startDate: string, windowDays: number): DayRange {
  return {
    start: addDays(startDate, -windowDays),
    end: addDays(startDate, -1),
  };
}

/** From the start date for the planned length, cut off at the last day with
 *  settled data. null while nothing after the start is settled yet. */
export function afterRange(input: {
  startDate: string;
  windowDays: number;
  lastDataDay: string;
}): (DayRange & { days: number; complete: boolean }) | null {
  const planned = addDays(input.startDate, input.windowDays - 1);
  const end = planned <= input.lastDataDay ? planned : input.lastDataDay;
  const days = spanDays(input.startDate, end);
  if (days < 1) return null;
  return {
    start: input.startDate,
    end,
    days,
    complete: planned <= input.lastDataDay,
  };
}

export type PlaceboPair = { before: DayRange; after: DayRange };

/** Earlier stretches the same length as the experiment, read exactly like the
 *  real before and after. Nothing changed in them, so whatever "effect" they
 *  show is the swing this group normally has. Newest first. */
export function placeboPairs(
  startDate: string,
  windowDays: number,
  count: number,
): PlaceboPair[] {
  const pairs: PlaceboPair[] = [];
  for (let k = 1; k <= count; k += 1) {
    const afterStart = addDays(startDate, -k * windowDays);
    pairs.push({
      after: { start: afterStart, end: addDays(afterStart, windowDays - 1) },
      before: {
        start: addDays(afterStart, -windowDays),
        end: addDays(afterStart, -1),
      },
    });
  }
  return pairs;
}
