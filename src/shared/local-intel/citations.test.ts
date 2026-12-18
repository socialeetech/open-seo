import { describe, expect, it } from "vitest";
import {
  citationTasks,
  directoriesFor,
  napMismatches,
  samePhone,
  sameAddress,
  type Citation,
  type Nap,
} from "./citations";

const scope = { trackerId: "t1", label: null, website: null };
const truth: Nap = {
  name: "Acme Dental Clinic",
  address: "12 MG Road, Navrangpura, Ahmedabad 380009",
  phone: "+91 98250 12345",
};

function citation(directory: string, over: Partial<Citation> = {}): Citation {
  return {
    directory,
    status: "listed",
    listingUrl: null,
    nameShown: null,
    addressShown: null,
    phoneShown: null,
    ...over,
  };
}

describe("matching details", () => {
  it("treats phones as the same whatever the formatting", () => {
    expect(samePhone("+91 98250 12345", "098250-12345")).toBe(true);
    expect(samePhone("98250 12345", "98250 99999")).toBe(false);
    expect(samePhone("123", "123")).toBe(false);
  });

  it("treats addresses as the same ignoring case, punctuation and extra detail", () => {
    expect(
      sameAddress(
        "12 MG Road, Navrangpura, Ahmedabad 380009",
        "12 mg road navrangpura ahmedabad 380009",
      ),
    ).toBe(true);
    expect(
      sameAddress("12 MG Road, Navrangpura, Ahmedabad", truth.address ?? ""),
    ).toBe(true);
    expect(sameAddress("44 Station Road, Surat", truth.address ?? "")).toBe(
      false,
    );
  });
});

describe("napMismatches", () => {
  it("reports each field that disagrees and skips unlisted directories", () => {
    const out = napMismatches(truth, [
      citation("justdial", {
        nameShown: "Acme Dental",
        phoneShown: "98250 12345",
      }),
      citation("sulekha", { addressShown: "44 Station Road, Surat" }),
      citation("bing", { status: "missing", nameShown: "Wrong Name" }),
      citation("apple", { status: "unknown", phoneShown: "11111 11111" }),
    ]);
    expect(out.map((m) => `${m.directory}:${m.field}`)).toEqual([
      "justdial:name",
      "sulekha:address",
    ]);
  });
});

describe("directoriesFor", () => {
  it("adds the directories that suit the kind of business", () => {
    const clinic = directoriesFor("Dental clinic").map((d) => d.id);
    expect(clinic).toContain("practo");
    expect(clinic).not.toContain("shiksha");
    const school = directoriesFor("Preschool").map((d) => d.id);
    expect(school).toContain("shiksha");
    expect(directoriesFor(null).map((d) => d.id)).not.toContain("practo");
  });
});

describe("citationTasks", () => {
  it("makes a task per confirmed-missing directory and one check task for the rest", () => {
    const tasks = citationTasks({
      scope,
      truth,
      businessType: null,
      citations: [citation("justdial", { status: "missing" })],
    });
    const keys = tasks.map((t) => t.key);
    expect(keys).toContain("local:t1:citation:add:justdial");
    expect(keys).toContain("local:t1:citation:check");
    expect(keys).not.toContain("local:t1:citation:add:bing");
    const check = tasks.find((t) => t.key === "local:t1:citation:check");
    expect(check?.evidence).not.toContain("Justdial");
  });

  it("creates a fix task when details differ and stays quiet when everything matches", () => {
    const mixed = citationTasks({
      scope,
      truth,
      businessType: null,
      citations: [citation("justdial", { phoneShown: "99999 11111" })],
    });
    const nap = mixed.find((t) => t.key === "local:t1:citation:nap");
    expect(nap?.evidence[0]).toContain("phone");
    const clean = citationTasks({
      scope,
      truth,
      businessType: null,
      citations: directoriesFor(null).map((d) =>
        citation(d.id, { status: "claimed", phoneShown: "+91 98250 12345" }),
      ),
    });
    expect(clean).toEqual([]);
  });

  it("gives Bing Places its own task, import steps included, until it is claimed", () => {
    const none = citationTasks({
      scope,
      truth,
      businessType: null,
      citations: [],
    });
    const task = none.find((t) => t.key === "local:t1:citation:bing-places");
    expect(task?.title).toBe("Put the business on Bing Places");
    expect(task?.steps.join(" ")).toContain(
      "import from Google Business Profile",
    );
    // It isn't repeated in the general "check these directories" list.
    expect(
      none.find((t) => t.key === "local:t1:citation:check")?.evidence,
    ).not.toContain("Bing Places");
    const listed = citationTasks({
      scope,
      truth,
      businessType: null,
      citations: [citation("bing", { status: "listed" })],
    });
    expect(
      listed.find((t) => t.key === "local:t1:citation:bing-places")?.title,
    ).toBe("Claim and verify the Bing Places listing");
    const done = citationTasks({
      scope,
      truth,
      businessType: null,
      citations: [citation("bing", { status: "claimed" })],
    });
    expect(done.some((t) => t.key.endsWith("bing-places"))).toBe(false);
  });
});
