// Decides whether GA4 key events are still firing. A property can have key
// events configured and still record none: a removed tag, a renamed event, a
// broken form. Every conversion conclusion downstream is empty until it is fixed.

export type KeyEventStatus =
  | "ok"
  | "silent"
  | "stopped"
  | "dropped"
  | "low_traffic";

export type KeyEventWindow = { sessions: number; keyEvents: number };

/** Below this many sessions in a 28-day window, zero events can be chance. */
export const MIN_SESSIONS_TO_JUDGE = 100;
/** A fall to this share of the previous window (or less) counts as a drop. */
const DROP_RATIO = 0.2;
/** The previous window needs at least this many events for a drop to mean anything. */
const MIN_PREVIOUS_EVENTS = 10;

export function classifyKeyEventActivity(
  current: KeyEventWindow,
  previous: KeyEventWindow,
): KeyEventStatus {
  if (current.sessions < MIN_SESSIONS_TO_JUDGE) return "low_traffic";
  if (current.keyEvents === 0) {
    return previous.keyEvents > 0 ? "stopped" : "silent";
  }
  if (
    previous.keyEvents >= MIN_PREVIOUS_EVENTS &&
    current.keyEvents <= previous.keyEvents * DROP_RATIO
  ) {
    return "dropped";
  }
  return "ok";
}

export function describeKeyEventStatus(status: KeyEventStatus): string {
  switch (status) {
    case "ok":
      return "Key events are firing.";
    case "silent":
      return "Traffic is arriving but no key event fired in the last 28 days or the 28 before. Conversion tracking is probably not set up or is broken.";
    case "stopped":
      return "Key events fired in the previous 28 days but none in the last 28. Something stopped them: check the tag, the event names and the forms.";
    case "dropped":
      return "Key events fell by 80% or more against the previous 28 days while traffic continued. Check what changed on the site.";
    case "low_traffic":
      return "Too little traffic in the last 28 days to judge whether key events are firing.";
  }
}
