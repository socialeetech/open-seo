import { describe, expect, it } from "vitest";
import { buildLinkGraph } from "./linkGraph";
import { findLinkOpportunities, phrasesFor } from "./linkOpportunities";

const page = (path: string, title: string, to: string[] = []) => ({
  url: `https://a.in${path}`,
  title,
  links: to.map((p) => ({ to: `https://a.in${p}`, anchor: "x" })),
});

describe("buildLinkGraph", () => {
  const pages = [
    page("/", "Home", ["/guide/", "/guide/a/"]),
    page("/guide/", "Guide", ["/guide/a/", "/guide/b/", "/guide/c/"]),
    page("/guide/a/", "A", ["/guide/", "/guide/b/", "/guide/a/"]),
    page("/guide/b/", "B", ["/guide/"]),
    page("/guide/c/", "C", ["/guide/"]),
    page("/guide/d/", "D", ["/guide/"]),
    page("/guide/e/", "E", ["/guide/", "/guide/b/", "/guide/c/"]),
    page("/lonely/", "Lonely", []),
  ];

  it("finds hubs, orphans and pages that link up to a hub", () => {
    const { nodes } = buildLinkGraph(pages);
    const role = (path: string) =>
      nodes.find((n) => n.url === `https://a.in${path}`)?.role;
    expect(role("/")).toBe("home");
    expect(role("/guide/")).toBe("hub");
    expect(role("/guide/d/")).toBe("orphan");
    expect(role("/lonely/")).toBe("orphan");
    expect(role("/guide/b/")).toBe("support");
  });

  it("counts a page once per linking page and ignores links to itself", () => {
    const { nodes, edges } = buildLinkGraph(pages);
    const a = nodes.find((n) => n.url === "https://a.in/guide/a/");
    expect(a?.inbound).toBe(2);
    expect(edges.some((e) => e.from === e.to)).toBe(false);
  });
});

describe("findLinkOpportunities", () => {
  it("suggests a page that names the orphan but doesn't link to it", () => {
    const pages = [
      page("/", "Home", ["/guide/"]),
      page("/guide/", "Guide", ["/guide/b/"]),
      page("/guide/b/", "B", []),
      page("/guide/sell-on-myntra/", "How to Sell on Myntra - Socialee", []),
    ];
    const { nodes, edges } = buildLinkGraph(pages);
    const found = findLinkOpportunities({
      nodes,
      edges,
      pages: [
        {
          url: "https://a.in/guide/b/",
          text: "Most sellers learn how to sell on Myntra first, then expand.",
        },
        { url: "https://a.in/guide/", text: "Nothing relevant here." },
      ],
      limit: 10,
    });
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({
      to: "https://a.in/guide/sell-on-myntra/",
      from: "https://a.in/guide/b/",
      anchor: "how to sell on myntra",
      reason: "orphan",
    });
    expect(found[0]?.context).toContain("learn how to sell on myntra first");
  });

  it("skips one-word names and pages that already link", () => {
    expect(phrasesFor("Blog | Brand", "https://a.in/blog/")).toEqual([]);
    expect(
      phrasesFor(
        "Profit Calculator - Brand",
        "https://a.in/profit-calculator/",
      ),
    ).toEqual(["profit calculator"]);
  });
});
