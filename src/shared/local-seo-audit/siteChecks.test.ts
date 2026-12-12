import { describe, expect, it } from "vitest";
import { checkSite } from "./siteChecks";

const good = `<html><head><title>Digital Marketing Agency in Ahmedabad | Socialee</title>
<meta name="description" content="We run social and ads from Ahmedabad.">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"MarketingAgency","name":"Socialee","address":"1 MG Road, Ahmedabad","telephone":"+91","geo":{"@type":"GeoCoordinates"},"openingHours":"Mo-Fr 10:00-18:00","sameAs":["https://g.page/socialee"]}</script></head>
<body><h1>Digital marketing agency in Ahmedabad</h1><p>Socialee, 1 MG Road, Ahmedabad Gujarat.</p>
<a href="tel:+91123">Call</a><a href="https://g.page/socialee">Maps</a>
<iframe src="https://www.google.com/maps/embed?pb=1"></iframe></body></html>`;

const base = {
  businessName: "Socialee",
  address: "1 MG Road, Ahmedabad, Gujarat",
  keywords: ["digital marketing agency ahmedabad"],
};

describe("checkSite", () => {
  it("has nothing to say about a well set up homepage", () => {
    expect(checkSite({ ...base, html: good })).toEqual([]);
  });

  it("flags a bare homepage with several issues", () => {
    const ids = checkSite({
      ...base,
      html: "<html><head></head><body><p>Hello</p></body></html>",
    }).map((f) => f.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        "site:no_localbusiness",
        "site:address",
        "site:no_title",
        "site:no_map",
        "site:no_tel",
        "site:h1",
        "site:keyword_body:digital marketing agency ahmedabad",
      ]),
    );
  });

  it("flags a keyword missing from the title but present in the page", () => {
    const html = good
      .replace("Digital Marketing Agency in Ahmedabad | Socialee", "Socialee")
      .replace(
        "<h1>Digital marketing agency in Ahmedabad</h1>",
        "<h1>Welcome</h1><p>digital marketing agency ahmedabad</p>",
      );
    const ids = checkSite({ ...base, html }).map((f) => f.id);
    expect(ids).toContain(
      "site:keyword_head:digital marketing agency ahmedabad",
    );
  });

  it("reports unreadable structured data", () => {
    const html = good.replace('{"@context"', "{ nope");
    expect(checkSite({ ...base, html }).map((f) => f.id)).toContain(
      "site:schema_broken",
    );
  });
});
