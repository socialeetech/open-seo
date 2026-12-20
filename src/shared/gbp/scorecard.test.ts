import { sort } from "remeda";
import { describe, expect, it } from "vitest";
import { compareNap, pageText } from "./nap";
import { buildScorecard } from "./scorecard";
import type { ScoreInput } from "./scoreTypes";
import type { GbpLocation } from "./types";

const NOW = new Date("2026-12-20T00:00:00Z");

const location: GbpLocation = {
  name: "locations/1",
  title: "Bright Dental",
  address: "12 MG Road, Ahmedabad, Gujarat 380001",
  primaryCategory: { id: "gcid:dentist", name: "Dentist" },
  additionalCategories: [{ id: "gcid:cosmetic", name: "Cosmetic dentist" }],
  description:
    "Bright Dental is a family dental clinic in Ahmedabad. We do check-ups, root canals, braces and teeth whitening, and we've looked after local families for twelve years. Our team speaks Gujarati, Hindi and English, and we open late on weekdays so work doesn't get in the way of care.",
  website: "https://brightdental.example",
  phone: "+91 98250 11111",
  hasHours: true,
  placeId: null,
  mapsUrl: null,
  services: [
    {
      name: "Teeth whitening",
      description:
        "Professional whitening in one visit, safe for most people and finished in about an hour.",
    },
    {
      name: "Root canal treatment",
      description:
        "Painless root canal treatment with a follow-up check, done under local anaesthetic.",
    },
    {
      name: "Braces",
      description:
        "Metal and clear braces, fitted and adjusted by our orthodontist every month.",
    },
    {
      name: "Dental check-up",
      description:
        "A full check-up with a clear plan and price before any treatment starts.",
    },
    {
      name: "Dental implants",
      description:
        "Single and multiple implants planned with a 3D scan and explained step by step.",
    },
  ],
};

function input(over: Partial<ScoreInput> = {}): ScoreInput {
  return {
    location,
    keywords: { list: ["dentist ahmedabad"], source: "tracked" },
    reviews: {
      averageRating: 4.7,
      totalReviews: 80,
      reviews: [
        {
          id: "1",
          stars: 5,
          comment: "Great",
          createdAt: "2026-12-10T00:00:00Z",
          repliedAt: "2026-12-11T00:00:00Z",
          reviewer: null,
        },
      ],
    },
    posts: [
      {
        name: "p",
        summary: "x",
        createdAt: "2026-12-15T00:00:00Z",
        state: null,
        searchUrl: null,
      },
    ],
    media: { photos: 40, videos: 2, latestAt: "2026-12-05T00:00:00Z" },
    siteText:
      "Bright Dental 12 MG Road Ahmedabad Gujarat 380001 call 98250 11111",
    citations: [],
    categoryCandidates: [],
    now: NOW,
    ...over,
  };
}

describe("buildScorecard", () => {
  it("gives a well kept profile a high score", () => {
    const card = buildScorecard(input());
    expect(card.score).toBeGreaterThanOrEqual(85);
    expect(card.label).toBe("Strong");
  });

  it("weights add up to 100", () => {
    const total = buildScorecard(input()).checks.reduce(
      (s, c) => s + c.weight,
      0,
    );
    expect(total).toBe(100);
  });

  it("scores a bare profile low and lists the biggest fixes first", () => {
    const card = buildScorecard(
      input({
        location: {
          ...location,
          description: null,
          services: [],
          primaryCategory: null,
          additionalCategories: [],
          website: null,
          phone: null,
          hasHours: false,
        },
        reviews: { averageRating: null, totalReviews: 0, reviews: [] },
        posts: [],
        media: { photos: 0, videos: 0, latestAt: null },
        siteText: null,
        keywords: { list: [], source: "none" },
      }),
    );
    expect(card.score).toBeLessThan(25);
    expect(card.label).toBe("Weak");
    const gains = card.actions.map((a) => a.gain);
    expect(gains).toEqual(sort(gains, (a, b) => b - a));
    expect(card.actions[0].checkId).toBe("category");
  });

  it("leaves out what it couldn't read instead of marking it zero", () => {
    const card = buildScorecard(
      input({ reviews: null, posts: null, media: null, siteText: null }),
    );
    expect(card.skipped).toEqual(
      expect.arrayContaining(["Reviews", "Posts", "Photos and video"]),
    );
    expect(card.score).toBeGreaterThan(60);
  });

  it("flags a name stuffed with the city and a keyword", () => {
    const card = buildScorecard(
      input({
        location: { ...location, title: "Best Dentist in Ahmedabad | Bright" },
      }),
    );
    const title = card.checks.find((c) => c.id === "title");
    expect(title?.points).toBeLessThan(0.5);
    expect(title?.actions[0].title).toMatch(/real name/);
  });

  it("flags categories that don't match the keywords", () => {
    const card = buildScorecard(
      input({
        keywords: {
          list: ["digital marketing agency ahmedabad"],
          source: "tracked",
        },
        categoryCandidates: [
          {
            term: "digital marketing agency ahmedabad",
            categories: [
              { id: "gcid:marketing_agency", name: "Marketing agency" },
            ],
          },
        ],
      }),
    );
    const cat = card.checks.find((c) => c.id === "category");
    expect(cat?.points).toBeLessThan(0.5);
    expect(cat?.actions[0].steps.join(" ")).toContain("Marketing agency");
  });

  it("asks for replies, low stars first", () => {
    const card = buildScorecard(
      input({
        reviews: {
          averageRating: 4.2,
          totalReviews: 3,
          reviews: [
            {
              id: "a",
              stars: 2,
              comment: "",
              createdAt: "2026-12-01T00:00:00Z",
              repliedAt: null,
              reviewer: null,
            },
            {
              id: "b",
              stars: 5,
              comment: "",
              createdAt: "2026-12-02T00:00:00Z",
              repliedAt: "2026-12-03T00:00:00Z",
              reviewer: null,
            },
          ],
        },
      }),
    );
    const replies = card.checks.find((c) => c.id === "replies");
    expect(replies?.points).toBeLessThanOrEqual(0.5);
    expect(replies?.actions[0].steps[0]).toMatch(/Start with the 1/);
  });
});

describe("compareNap", () => {
  it("matches the phone however it's written", () => {
    const rows = compareNap(location, "call 098250-11111 now", []);
    expect(rows.find((r) => r.field === "phone")?.ok).toBe(true);
  });

  it("reports a listing that shows another phone", () => {
    const rows = compareNap(location, null, [
      {
        directory: "Justdial",
        status: "listed",
        nameShown: "Bright Dental",
        addressShown: "12 MG Road, Ahmedabad",
        phoneShown: "+91 98765 00000",
      },
    ]);
    const bad = rows.filter((r) => !r.ok);
    expect(bad).toHaveLength(1);
    expect(bad[0]).toMatchObject({ source: "Justdial", field: "phone" });
  });

  it("reads tel links and drops scripts", () => {
    const text = pageText(
      '<script>var x="Bright Dental"</script><a href="tel:+919825011111">Call</a>',
    );
    expect(text).not.toContain("var x");
    expect(text.replace(/\D/g, "")).toContain("9825011111");
  });
});
