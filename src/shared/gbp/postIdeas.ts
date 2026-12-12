import type { GbpLocation } from "./types";

// Starting points for a post, filled in with facts the profile already holds.
// They're drafts to edit, not finished copy, and nothing is posted until
// someone presses Publish.

export type PostIdea = { label: string; text: string };

function cityOf(address: string | null): string | null {
  return /,\s*([^,]+),\s*[^,]*$/.exec(address ?? "")?.[1]?.trim() ?? null;
}

export function postIdeas(
  location: GbpLocation,
  keywords: string[],
): PostIdea[] {
  const city = cityOf(location.address);
  const where = city ? ` in ${city}` : "";
  const topic = keywords[0] ?? location.primaryCategory?.name ?? "our work";
  const name = location.title;
  const call = location.phone ? ` Call us on ${location.phone}.` : "";
  return [
    {
      label: "What we do",
      text: `${name} is a ${(location.primaryCategory?.name ?? "local business").toLowerCase()}${where}. Most of our work is ${topic}. If you're not sure where to start, tell us what you're trying to get done and we'll say honestly whether we can help.${call}`,
    },
    {
      label: "A question we get a lot",
      text: `People often ask us about ${topic}${where}. Short answer: it depends on [your situation]. Here's how we'd think about it: [two or three sentences from a real conversation].`,
    },
    {
      label: "Recent work",
      text: `This week we finished [a real job or project]${where}. The problem was [what the customer had]. What we did: [what changed]. Happy to talk through how we'd approach yours.`,
    },
    {
      label: "Open and ready",
      text: `We're open [days and hours]${where}. Walk in, call or message us about ${topic}.${call}`,
    },
  ];
}
