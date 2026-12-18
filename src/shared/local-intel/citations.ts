import type { TaskDraft } from "@/shared/seo-tasks/types";
import { draftOf, type LocalScope } from "./taskKit";

// Citations are mentions of the business's name, address and phone outside its
// own profile and site. Google uses agreement between them as one signal that
// the business is real and where it says it is. We can't read directories for
// you, so this is a tracker: what's listed, what shows, and where it disagrees.

export type Directory = {
  id: string;
  name: string;
  /** What kind of business it matters for, or "all". */
  scope: "all" | "health" | "services" | "retail" | "education";
  note: string;
};

// Directories that matter for businesses in India. The first group is worth
// having for almost anyone; the rest depend on the kind of business.
export const DIRECTORIES: Directory[] = [
  {
    id: "google",
    name: "Google Business Profile",
    scope: "all",
    note: "The one that matters most.",
  },
  {
    id: "bing",
    name: "Bing Places",
    scope: "all",
    note: "Feeds Bing, Copilot and other apps.",
  },
  {
    id: "apple",
    name: "Apple Business Connect",
    scope: "all",
    note: "Feeds Apple Maps and Siri.",
  },
  {
    id: "justdial",
    name: "Justdial",
    scope: "all",
    note: "Still the biggest local directory in India.",
  },
  {
    id: "facebook",
    name: "Facebook page",
    scope: "all",
    note: "Name, address and phone should match.",
  },
  {
    id: "instagram",
    name: "Instagram profile",
    scope: "all",
    note: "Link to the website and keep the contact details the same.",
  },
  {
    id: "linkedin",
    name: "LinkedIn company page",
    scope: "all",
    note: "Often shows up for the brand name.",
  },
  {
    id: "sulekha",
    name: "Sulekha",
    scope: "services",
    note: "Local services marketplace.",
  },
  {
    id: "indiamart",
    name: "IndiaMART",
    scope: "retail",
    note: "For suppliers and manufacturers.",
  },
  {
    id: "yellowpages",
    name: "Yellow Pages India",
    scope: "all",
    note: "Older, but still read by crawlers.",
  },
  {
    id: "practo",
    name: "Practo",
    scope: "health",
    note: "Doctors and clinics.",
  },
  {
    id: "lybrate",
    name: "Lybrate",
    scope: "health",
    note: "Doctors and clinics.",
  },
  {
    id: "urbancompany",
    name: "Urban Company",
    scope: "services",
    note: "Home and beauty services.",
  },
  {
    id: "shiksha",
    name: "Shiksha",
    scope: "education",
    note: "Colleges and courses.",
  },
  {
    id: "collegedunia",
    name: "Collegedunia",
    scope: "education",
    note: "Colleges and courses.",
  },
];

export const CITATION_STATUSES = [
  "unknown",
  "listed",
  "claimed",
  "missing",
] as const;
export type CitationStatus = (typeof CITATION_STATUSES)[number];

export type Citation = {
  directory: string;
  status: CitationStatus;
  listingUrl: string | null;
  nameShown: string | null;
  addressShown: string | null;
  phoneShown: string | null;
};

export type Nap = {
  name: string;
  address: string | null;
  phone: string | null;
};

const clean = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
const digits = (s: string) => s.replace(/\D+/g, "");

/** Same phone, ignoring spaces, dashes and a +91 or leading 0. */
export function samePhone(a: string, b: string): boolean {
  const x = digits(a).slice(-10);
  const y = digits(b).slice(-10);
  return x.length >= 8 && x === y;
}

/** Same address once punctuation and case are ignored, or one contains the other. */
export function sameAddress(a: string, b: string): boolean {
  const x = clean(a);
  const y = clean(b);
  return (
    x.length > 0 && y.length > 0 && (x === y || x.includes(y) || y.includes(x))
  );
}

export type Mismatch = {
  directory: string;
  field: "name" | "address" | "phone";
  shown: string;
  expected: string;
};

/** Where a listing's details don't match what the business says they are. */
export function napMismatches(truth: Nap, citations: Citation[]): Mismatch[] {
  const out: Mismatch[] = [];
  for (const c of citations) {
    if (c.status === "missing" || c.status === "unknown") continue;
    if (c.nameShown && clean(c.nameShown) !== clean(truth.name))
      out.push({
        directory: c.directory,
        field: "name",
        shown: c.nameShown,
        expected: truth.name,
      });
    if (
      c.addressShown &&
      truth.address &&
      !sameAddress(c.addressShown, truth.address)
    )
      out.push({
        directory: c.directory,
        field: "address",
        shown: c.addressShown,
        expected: truth.address,
      });
    if (c.phoneShown && truth.phone && !samePhone(c.phoneShown, truth.phone))
      out.push({
        directory: c.directory,
        field: "phone",
        shown: c.phoneShown,
        expected: truth.phone,
      });
  }
  return out;
}

/** Directories that suit this business, general ones first. */
export function directoriesFor(businessType: string | null): Directory[] {
  const kind = (businessType ?? "").toLowerCase();
  const scope = /clinic|hospital|doctor|dental|health|ivf|care|pharma/.test(
    kind,
  )
    ? "health"
    : /school|college|university|institute|coaching|course|education|preschool/.test(
          kind,
        )
      ? "education"
      : /shop|store|retail|supplier|manufactur|wholesale/.test(kind)
        ? "retail"
        : /repair|service|salon|plumb|clean|solar|contractor|agency/.test(kind)
          ? "services"
          : null;
  return DIRECTORIES.filter((d) => d.scope === "all" || d.scope === scope);
}

const MAX_MISSING_TASKS = 6;

/** How to get on Bing Places. It has no API, so this is done and marked by hand. */
export const BING_PLACES_STEPS = [
  "Open Bing Places for Business and sign in with a Microsoft, Google or Facebook account.",
  "Choose to import from Google Business Profile, sign in with the Google account that manages the profile, and pick the location. Name, address, phone, hours, category and photos come across.",
  "Check the imported name, address and phone against the Google profile, letter for letter. Add the website link.",
  "Verify it. If the Google profile is already verified, Bing often accepts that. If not, it offers a phone call, text, email or postcard.",
  "Come back to the Citations tab, mark Bing Places as claimed, and paste the listing link.",
] as const;

const BING = "bing";

/** One job for Bing Places, kept apart from the general directory checks. */
function bingTask(
  scope: LocalScope,
  truth: Nap,
  saved: Citation | undefined,
): TaskDraft | null {
  if (saved?.status === "claimed") return null;
  const listed = saved?.status === "listed";
  return draftOf(scope, {
    id: "citation:bing-places",
    type: "local-citation",
    source: "setup",
    title: listed
      ? "Claim and verify the Bing Places listing"
      : "Put the business on Bing Places",
    detail: listed
      ? "A listing exists but isn't marked as claimed. An unclaimed listing can't be edited, and its details drift."
      : "Bing Places feeds Bing, Copilot and other apps that use Bing's data. Importing from the Google profile takes about ten minutes.",
    priority: saved?.status === "missing" ? 62 : 58,
    steps: [
      ...BING_PLACES_STEPS,
      `Every detail should read exactly: ${truth.name}${truth.address ? `, ${truth.address}` : ""}${truth.phone ? `, ${truth.phone}` : ""}.`,
    ],
    evidence: [
      saved?.status === "missing"
        ? "Marked missing on Bing Places."
        : listed
          ? "Marked listed, not claimed."
          : "Not checked yet.",
    ],
    expect:
      "The listing is claimed and matches the Google profile, so Bing and Copilot show the right address and phone.",
  });
}

export function citationTasks(input: {
  scope: LocalScope;
  truth: Nap;
  citations: Citation[];
  businessType: string | null;
}): TaskDraft[] {
  const { scope, truth, citations } = input;
  const byDir = new Map(citations.map((c) => [c.directory, c]));
  const out: TaskDraft[] = [];
  const missing = directoriesFor(input.businessType).filter((d) => {
    const c = byDir.get(d.id);
    return !c || c.status === "missing";
  });
  // Only directories someone has marked missing are certain. The rest are
  // "unknown": ask the team to check them rather than say they're absent.
  const confirmedMissing = missing.filter(
    (d) => d.id !== BING && byDir.get(d.id)?.status === "missing",
  );
  const unchecked = missing.filter(
    (d) =>
      d.id !== BING &&
      (!byDir.has(d.id) || byDir.get(d.id)?.status === "unknown"),
  );
  if (directoriesFor(input.businessType).some((d) => d.id === BING)) {
    const bing = bingTask(scope, truth, byDir.get(BING));
    if (bing) out.push(bing);
  }
  for (const d of confirmedMissing.slice(0, MAX_MISSING_TASKS)) {
    out.push(
      draftOf(scope, {
        id: `citation:add:${d.id}`,
        type: "local-citation",
        source: "setup",
        title: `Create the ${d.name} listing`,
        detail: `${d.note} The business isn't listed there.`,
        priority:
          d.id === "google"
            ? 90
            : d.id === "bing" || d.id === "justdial"
              ? 56
              : 40,
        steps: [
          `Create or claim the listing on ${d.name} using exactly: ${truth.name}${truth.address ? `, ${truth.address}` : ""}${truth.phone ? `, ${truth.phone}` : ""}.`,
          "Pick the same primary category as the Google profile, add the website, hours and a few real photos.",
          "Come back and mark it listed, and paste the link.",
        ],
        evidence: [`Marked missing on ${d.name}.`],
        expect: "The listing exists with matching details.",
      }),
    );
  }
  if (unchecked.length > 0) {
    out.push(
      draftOf(scope, {
        id: "citation:check",
        type: "local-citation",
        source: "setup",
        title: `Check ${unchecked.length} directories for the listing`,
        detail:
          "We can't read directories for you, so these are still marked unknown.",
        priority: 34,
        steps: [
          "Search each one for the business name and the phone number.",
          "Mark each as listed or missing in the Citations tab, with the details it shows.",
        ],
        evidence: unchecked.slice(0, 8).map((d) => d.name),
        expect: "Every directory is marked listed or missing.",
      }),
    );
  }
  const mismatches = napMismatches(truth, citations);
  if (mismatches.length > 0) {
    out.push(
      draftOf(scope, {
        id: "citation:nap",
        type: "local-citation",
        source: "setup",
        title: `Fix name, address or phone on ${new Set(mismatches.map((m) => m.directory)).size} listings`,
        detail:
          "These directories show details that don't match the business. Mixed-up details make it harder for Google to trust the address.",
        priority: 66,
        steps: [
          "Update each listing to match the profile exactly, same spelling, same order, same phone format.",
          "If you can't log in, use the directory's 'claim this listing' or 'report incorrect details' route.",
          "Mark each as fixed here once it's changed.",
        ],
        evidence: mismatches
          .slice(0, 10)
          .map(
            (m) =>
              `${m.directory}: ${m.field} shows "${m.shown}", should be "${m.expected}".`,
          ),
        expect: "No listing shows details that differ from the profile.",
      }),
    );
  }
  return out;
}
