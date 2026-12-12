import { describe, expect, it } from "vitest";
import { findLocalQueries, organicTasks } from "./organic";

const scope = { trackerId: "t1", label: null, website: null };

function row(
  query: string,
  over: {
    page?: string;
    clicks?: number;
    impressions?: number;
    position?: number;
  } = {},
) {
  return {
    query,
    page: "/",
    clicks: 0,
    impressions: 100,
    position: 8,
    ...over,
  };
}

const rows = [
  row("dentist near me", { clicks: 4, impressions: 200, position: 6 }),
  row("dentist in Navrangpura", { clicks: 10, impressions: 100, position: 3 }),
  row("Dentist  in navrangpura", {
    page: "/area",
    clicks: 0,
    impressions: 100,
    position: 5,
  }),
  row("dentist in Surat", { impressions: 50, position: 12 }),
  row("what is a root canal", { clicks: 30, impressions: 900, position: 2 }),
  row("navrangpurasomething", { impressions: 80 }),
];

describe("findLocalQueries", () => {
  const out = findLocalQueries(rows, ["Navrangpura", "Bopal"]);

  it("picks near-me searches and searches with a served place, whole words only", () => {
    expect(new Set(out.queries.map((q) => q.query))).toEqual(
      new Set(["dentist in navrangpura", "dentist near me"]),
    );
  });

  it("merges the same search across pages and weights position by impressions", () => {
    const q = out.queries.find((x) => x.query === "dentist in navrangpura");
    expect(q?.impressions).toBe(200);
    expect(q?.clicks).toBe(10);
    expect(q?.position).toBeCloseTo(4);
    expect(q?.pages).toEqual(["/", "/area"]);
  });

  it("reports totals and the share of site clicks", () => {
    expect(out.clicks).toBe(14);
    expect(out.clickShare).toBeCloseTo(14 / 44);
  });

  it("summarises each served place, including ones with no searches", () => {
    expect(out.byPlace.find((p) => p.place === "Navrangpura")?.queries).toBe(1);
    expect(out.byPlace.find((p) => p.place === "Bopal")).toMatchObject({
      impressions: 0,
      bestPosition: null,
    });
  });

  it("copes with no rows and special characters in a place name", () => {
    expect(findLocalQueries([], ["C.G. Road"]).clickShare).toBe(0);
    expect(
      findLocalQueries([row("dentist c.g. road")], ["C.G. Road"]).queries,
    ).toHaveLength(1);
  });
});

describe("organicTasks", () => {
  const organic = findLocalQueries(rows, ["Navrangpura", "Bopal"]);

  it("lifts searches stuck between positions 4 and 20", () => {
    const keys = organicTasks(scope, organic, ["Navrangpura", "Bopal"]).map(
      (t) => t.key,
    );
    expect(keys).toContain("local:t1:organic:push");
  });

  it("flags a served place with no impressions", () => {
    const tasks = organicTasks(scope, organic, ["Navrangpura", "Bopal"]);
    expect(tasks.map((t) => t.key)).toContain("local:t1:organic:place:bopal");
    expect(tasks.map((t) => t.key)).not.toContain(
      "local:t1:organic:place:navrangpura",
    );
  });
});
