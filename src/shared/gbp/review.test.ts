import { describe, expect, it } from "vitest";
import { toInsights, toKeywords, toLocation } from "./parse";
import { reviewProfile, type ReviewInput } from "./review";

const location = toLocation({
  name: "locations/1",
  title: "Socialee",
  storefrontAddress: {
    addressLines: ["1 MG Road"],
    locality: "Ahmedabad",
    administrativeArea: "Gujarat",
    postalCode: "380001",
  },
  categories: {
    primaryCategory: {
      name: "categories/gcid:marketing_agency",
      displayName: "Marketing agency",
    },
  },
  profile: { description: "We run social media and ads." },
  websiteUri: "https://socialee.in",
  phoneNumbers: { primaryPhone: "+91 99999 99999" },
  regularHours: { periods: [{}] },
});

function input(over: Partial<ReviewInput> = {}): ReviewInput {
  return {
    location,
    trackedKeywords: ["digital marketing agency ahmedabad"],
    insights: null,
    searchKeywords: [],
    categoryCandidates: [],
    lastPostAt: undefined,
    now: new Date("2026-12-13T00:00:00Z"),
    ...over,
  };
}

const ids = (i: ReviewInput) => reviewProfile(i).map((x) => x.id);

const day = (n: number, v: number) => ({
  date: { year: 2026, month: 11, day: n },
  value: String(v),
});

describe("toLocation", () => {
  it("reads address, categories and hours", () => {
    expect(location.address).toBe("1 MG Road, Ahmedabad, Gujarat, 380001");
    expect(location.primaryCategory?.name).toBe("Marketing agency");
    expect(location.hasHours).toBe(true);
  });
});

describe("reviewProfile", () => {
  it("flags a short description missing tracked words and the city", () => {
    expect(ids(input())).toEqual(
      expect.arrayContaining([
        "gbp:short_description",
        "gbp:keywords_missing",
        "gbp:city_missing",
      ]),
    );
  });

  it("flags a missing description, website, phone and hours", () => {
    const bare = {
      ...location,
      description: null,
      website: null,
      phone: null,
      hasHours: false,
      primaryCategory: null,
    };
    expect(ids(input({ location: bare }))).toEqual(
      expect.arrayContaining([
        "gbp:no_primary",
        "gbp:no_description",
        "gbp:no_website",
        "gbp:no_phone",
        "gbp:no_hours",
      ]),
    );
  });

  it("flags links and shouting in the description", () => {
    const loud = {
      ...location,
      description: `VISIT US AT HTTPS://X.IN NOW FOR THE BEST MARKETING SERVICES IN THE CITY ${"A".repeat(10)}`,
    };
    const got = ids(input({ location: loud }));
    expect(got).toContain("gbp:description_link");
    expect(got).toContain("gbp:description_caps");
  });

  it("suggests categories that aren't on the profile yet", () => {
    const got = reviewProfile(
      input({
        categoryCandidates: [
          {
            term: "seo",
            categories: [
              {
                id: "categories/gcid:marketing_agency",
                name: "Marketing agency",
              },
              { id: "categories/gcid:seo_service", name: "SEO service" },
            ],
          },
        ],
      }),
    );
    const cat = got.filter((x) => x.id.startsWith("gbp:category:"));
    expect(cat).toHaveLength(1);
    expect(cat[0].title).toContain("SEO service");
  });

  it("uses the performance numbers", () => {
    const days = Array.from({ length: 56 }, (_, i) => i + 1);
    const series = (metric: string, f: (i: number) => number) => ({
      dailyMetric: metric,
      timeSeries: {
        datedValues: days.map((d) => day(((d - 1) % 28) + 1, f(d))),
      },
    });
    const insights = toInsights(
      {
        multiDailyMetricTimeSeries: [
          {
            dailyMetricTimeSeries: [
              series("BUSINESS_IMPRESSIONS_MOBILE_SEARCH", (d) =>
                d <= 28 ? 10 : 4,
              ),
              series("WEBSITE_CLICKS", () => 0),
            ],
          },
        ],
      },
      "2026-10-17",
      "2026-12-11",
    );
    const got = ids(input({ insights }));
    expect(got).toEqual(
      expect.arrayContaining([
        "gbp:views_down",
        "gbp:low_actions",
        "gbp:no_website_clicks",
      ]),
    );
  });

  it("flags search terms that aren't tracked", () => {
    const searchKeywords = toKeywords({
      searchKeywordsCounts: [
        {
          searchKeyword: "instagram reels help",
          insightsValue: { value: "40" },
        },
        { searchKeyword: "rare term", insightsValue: { threshold: "15" } },
      ],
    });
    expect(searchKeywords[1]).toMatchObject({
      impressions: null,
      lessThan: 15,
    });
    expect(ids(input({ searchKeywords }))).toContain("gbp:new_terms");
  });

  it("asks for a post when there are none or the last is old", () => {
    expect(ids(input({ lastPostAt: null }))).toContain("gbp:no_recent_post");
    expect(ids(input({ lastPostAt: "2026-10-01T00:00:00Z" }))).toContain(
      "gbp:no_recent_post",
    );
    expect(ids(input({ lastPostAt: "2026-12-10T00:00:00Z" }))).not.toContain(
      "gbp:no_recent_post",
    );
  });
});
