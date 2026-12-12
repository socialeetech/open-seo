import { describe, expect, it } from "vitest";
import { localPrompts } from "./prompts";
import {
  keywordIdeas,
  placesFromAddress,
  servicesFromKeywords,
} from "./keywords";

describe("localPrompts", () => {
  const prompts = localPrompts({
    brand: "Acme Dental",
    category: "dental clinic",
    services: ["teeth whitening"],
    places: ["Navrangpura", "Bopal"],
    rivals: ["Smile Hub"],
  });

  it("covers finding, service, price, trust and comparison questions", () => {
    const kinds = new Set(prompts.map((p) => p.kind));
    expect(kinds).toEqual(
      new Set(["compare", "discover", "price", "service", "trust"]),
    );
    expect(prompts.map((p) => p.prompt)).toContain(
      "What are the best dental clinic in Navrangpura?",
    );
    expect(prompts.map((p) => p.prompt)).toContain(
      "Acme Dental or Smile Hub: which is better in Navrangpura?",
    );
  });

  it("has no duplicates and stays within the cap", () => {
    const text = prompts.map((p) => p.prompt.toLowerCase());
    expect(new Set(text).size).toBe(text.length);
    expect(prompts.length).toBeLessThanOrEqual(30);
  });

  it("still gives brand questions with nothing else known", () => {
    const bare = localPrompts({
      brand: "Acme",
      category: null,
      services: [],
      places: [],
      rivals: [],
    });
    expect(bare.map((p) => p.kind)).toEqual(["trust"]);
  });
});

describe("keywordIdeas", () => {
  it("skips what's already tracked, ignoring case and spacing", () => {
    const ideas = keywordIdeas({
      category: "Dental Clinic",
      services: ["teeth whitening"],
      places: ["Navrangpura"],
      existing: ["Dental  clinic", "dental clinic near me"],
    }).map((i) => i.keyword);
    expect(ideas).not.toContain("dental clinic");
    expect(ideas).not.toContain("dental clinic near me");
    expect(ideas).toContain("dental clinic in navrangpura");
    expect(ideas).toContain("teeth whitening in navrangpura");
  });

  it("returns nothing when it knows nothing", () => {
    expect(
      keywordIdeas({ category: null, services: [], places: [], existing: [] }),
    ).toEqual([]);
  });
});

describe("placesFromAddress", () => {
  it("takes the area and the city from a typical Indian address", () => {
    expect(
      placesFromAddress("12 MG Road, Navrangpura, Ahmedabad, Gujarat 380009"),
    ).toEqual(["Ahmedabad", "Navrangpura"]);
  });

  it("copes with empty and short addresses", () => {
    expect(placesFromAddress(null)).toEqual([]);
    expect(placesFromAddress("Ahmedabad")).toEqual(["Ahmedabad"]);
  });
});

describe("servicesFromKeywords", () => {
  it("leaves the service once places, filler and the category are removed", () => {
    expect(
      servicesFromKeywords({
        keywords: [
          "teeth whitening in Navrangpura",
          "best dental clinic near me",
          "root canal",
          "Root  canal near me",
          "dental clinic",
        ],
        places: ["Navrangpura"],
        category: "dental clinic",
      }),
    ).toEqual(["teeth whitening", "root canal"]);
  });
});
