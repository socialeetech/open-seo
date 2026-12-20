import { describe, expect, it } from "vitest";
import { GBP_POST_MAX_CHARS } from "@/shared/gbp";
import { postIdeas } from "./postIdeas";
import type { GbpLocation } from "./types";

const location: GbpLocation = {
  name: "locations/1",
  title: "Bright Dental",
  address: "12 MG Road, Ahmedabad, Gujarat 380001",
  primaryCategory: { id: "gcid:dentist", name: "Dentist" },
  additionalCategories: [],
  description: null,
  website: "https://example.com",
  phone: null,
  hasHours: true,
  placeId: null,
  mapsUrl: null,
  services: [],
};

describe("postIdeas", () => {
  it("returns several drafts that fit in a post", () => {
    const ideas = postIdeas(location, ["dentist in ahmedabad"]);
    expect(ideas.length).toBeGreaterThanOrEqual(3);
    for (const idea of ideas) {
      expect(idea.text.length).toBeGreaterThan(20);
      expect(idea.text.length).toBeLessThanOrEqual(GBP_POST_MAX_CHARS);
    }
  });

  it("works with no tracked keywords", () => {
    expect(postIdeas(location, []).length).toBeGreaterThan(0);
  });
});
