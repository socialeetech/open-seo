import { describe, expect, it } from "vitest";
import { addDays } from "@/shared/experiments/windows";
import { detectDrop, hasRecovered, type SearchDay } from "./detect";
import { SPAM_PATTERN } from "./spam";
import { dropTask, type DropEvidence, type DropSubject } from "./diagnose";

const FIRST = "2026-11-10"; // a Tuesday

/** Four normal weeks, quiet at weekends, then the days given. */
function history(recent: Array<Partial<SearchDay>>): SearchDay[] {
  const usual = Array.from({ length: 28 }, (_, i) => {
    const day = addDays(FIRST, i - 28);
    const weekend = [0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay());
    return {
      day,
      clicks: weekend ? 4 : 20,
      impressions: weekend ? 100 : 400,
      position: 4,
    };
  });
  return [
    ...usual,
    ...recent.map((r, i) => ({
      day: addDays(FIRST, i),
      clicks: 20,
      impressions: 400,
      position: 4,
      ...r,
    })),
  ];
}

const subject: DropSubject = {
  kind: "query",
  name: "arm sleeves",
  url: "https://shop.test/sleeves",
  query: "arm sleeves",
};
const evidence: DropEvidence = {
  page: {
    state: "read",
    finalUrl: "https://shop.test/sleeves",
    title: "Arm sleeve for running",
    description: "Sleeves",
    noindex: false,
    canonical: "https://shop.test/sleeves/",
    hasImage: true,
    brokenImages: [],
    soldOut: false,
  },
  index: { indexed: true, state: "Submitted and indexed" },
  changes: [],
  otherPage: null,
  lostQueries: [],
  stoppedQueries: [],
  lostPages: [],
  mostlyOnePage: false,
};
const drop = (recent: Array<Partial<SearchDay>>) => {
  const found = detectDrop(history(recent), FIRST);
  if (!found) throw new Error("expected a drop");
  return found;
};
const SLIPPED = [
  { clicks: 6, position: 9 },
  { clicks: 5, position: 9 },
  { clicks: 7, position: 9 },
];

describe("detectDrop", () => {
  it("reports clicks that fall three days running", () => {
    expect(drop(SLIPPED)).toMatchObject({
      kind: "clicks",
      clicks: 18,
      expectedClicks: 60,
      lastDay: "2026-11-12",
    });
  });

  it("ignores one bad day and a normal weekend", () => {
    expect(detectDrop(history([{ clicks: 0 }, {}, {}]), FIRST)).toBeNull();
    const saturday = history([{}, {}, {}, {}, { clicks: 4 }, { clicks: 4 }]);
    expect(detectDrop(saturday, "2026-11-13")).toBeNull();
  });

  it("reports a fall in position even while clicks hold", () => {
    const fell = [{ position: 8 }, { position: 8 }, { position: 9 }];
    expect(drop(fell).kind).toBe("rank");
  });

  it("counts days without any data as days it didn't show", () => {
    expect(drop([])).toMatchObject({ clicks: 0, position: null });
  });
});

describe("hasRecovered", () => {
  it("compares with the days before the drop, not the bad ones", () => {
    const back = history([...SLIPPED, {}, { clicks: 5 }, { clicks: 5 }]);
    expect(hasRecovered(back, FIRST, "2026-11-15")).toBe(true);
    expect(hasRecovered(back, FIRST, "2026-11-12")).toBe(false);
  });
});

describe("dropTask", () => {
  it("leads with what is broken and asks for no money then", () => {
    const task = dropTask("k", subject, drop(SLIPPED), {
      ...evidence,
      page: {
        ...evidence.page,
        state: "read",
        finalUrl: subject.url,
        title: null,
        description: null,
        noindex: true,
        canonical: null,
        hasImage: true,
        soldOut: false,
        brokenImages: ["https://shop.test/a.jpg"],
      },
    });
    expect(task?.draft.detail).toContain("noindex");
    expect(task?.draft.evidence.join("\n")).toContain("a.jpg");
    expect(task?.paidCheck).toBeNull();
  });

  it("points at an edit made just before", () => {
    const task = dropTask("k", subject, drop(SLIPPED), {
      ...evidence,
      changes: [{ day: "2026-11-09", summary: "Title changed" }],
    });
    expect(task?.draft.evidence).toContain("Edited 2026-11-09: Title changed");
    expect(task?.paidCheck).toBeNull();
  });

  it("asks before a paid look when the free checks explain nothing", () => {
    const task = dropTask("k", subject, drop(SLIPPED), evidence);
    expect(task?.paidCheck).toContain('"arm sleeves"');
  });

  it("files nothing when fewer people simply searched", () => {
    const quiet = [1, 2, 3].map(() => ({ clicks: 5, impressions: 100 }));
    expect(dropTask("k", subject, drop(quiet), evidence)).toBeNull();
    // Vanishing from a search is a lost ranking, however quiet it looks.
    const stopped = { ...evidence, stoppedQueries: ["sleeves"] };
    const task = dropTask("k", subject, drop(quiet), stopped);
    expect(task?.draft.detail).toContain("hardly shows it any more");
  });
});

describe("SPAM_PATTERN", () => {
  it("catches gambling names without flagging ordinary searches", () => {
    const flagged = [
      "somatoto slot",
      "hokitogel 99",
      "slot online",
      "in toto meaning",
      "toto wash basin",
      "judi hui kahani",
      "coin slot machine toy",
    ].filter((query) => new RegExp(SPAM_PATTERN).test(query));
    expect(flagged).toEqual(["somatoto slot", "hokitogel 99", "slot online"]);
  });
});
