import { pathOf, type TaskContext } from "./context";
import type { SitePage, TaskDraft } from "./types";

// Jobs for an online store, read from the site itself: product pages that
// search engines can't read as products, that say little, that carry no alt
// text, or that nothing links to. Each is one grouped job, so a store with
// hundreds of products gets four tasks, not four hundred.

const MIN_PRODUCTS = 3;
const THIN_PRODUCT_WORDS = 120;
const SHOW = 6;

const isProduct = (p: SitePage): boolean =>
  p.type === "product" || /\/products?\//i.test(pathOf(p.url));

const sample = (pages: SitePage[]): string[] =>
  pages.slice(0, SHOW).map((p) => pathOf(p.url));

function group(
  pages: SitePage[],
  draft: Omit<TaskDraft, "evidence" | "url" | "query" | "estClicks" | "source">,
  evidence: string,
): TaskDraft {
  return {
    ...draft,
    source: "site",
    evidence: [
      `${pages.length} product pages. For example: ${sample(pages).join(", ")}.`,
      evidence,
    ],
    url: pages[0]?.url ?? null,
    query: null,
    estClicks: null,
  };
}

export function storeTasks(ctx: TaskContext): TaskDraft[] {
  if (!ctx.site) return [];
  const products = ctx.site.pages.filter(
    (p) => isProduct(p) && (p.robots ?? "").indexOf("noindex") === -1,
  );
  if (products.length < MIN_PRODUCTS) return [];
  const out: TaskDraft[] = [];

  const noMarkup = products.filter(
    (p) => !p.schemaTypes.some((t) => /^(Product|ProductGroup)$/i.test(t)),
  );
  if (noMarkup.length > 0) {
    out.push(
      group(
        noMarkup,
        {
          key: "technical:store:product-schema",
          category: "technical",
          type: "product_schema",
          title: `${noMarkup.length} product pages have no Product markup`,
          detail:
            "Without Product and Offer markup, Google has to guess the price, stock and brand from the page. Pages with it can qualify for merchant listings and rich results.",
          steps: [
            "Use the theme's or the store's built-in Product markup, or one reliable SEO plugin. Don't stack two, or the page ends up with duplicate Product items.",
            "Include name, image, description, sku, brand, offers (price, priceCurrency, availability, url), and shippingDetails and hasMerchantReturnPolicy when the store has them.",
            "Test one product in the Rich Results Test, and check the price in the markup equals the price on the page and in the Merchant Center feed.",
            "Add aggregateRating only from reviews shown on the page.",
          ],
          expect:
            "Valid Product items in Search Console's Merchant listings report and fewer 'missing price' or 'missing availability' feed issues.",
          priority: Math.min(88, 60 + Math.round(noMarkup.length / 4)),
        },
        "Checked from the page source, so markup added by a script after load may not be seen. Open one page in the Rich Results Test before changing a whole theme.",
      ),
    );
  }

  const thin = products.filter(
    (p) => p.words > 0 && p.words < THIN_PRODUCT_WORDS,
  );
  if (thin.length > 0) {
    out.push(
      group(
        thin,
        {
          key: "content:store:thin-products",
          category: "content",
          type: "product_copy",
          title: `${thin.length} product pages say very little`,
          detail:
            "A product page with a title and a price has nothing to match a search against, and nothing that sets it apart from the same product on a marketplace.",
          steps: [
            "Start with the products that already get views in Search Console, then the best sellers.",
            "Add who it's for, what's in the pack, how to use or store it, what makes this one different, and a straight answer to the question buyers ask most.",
            `Aim to say something true that the supplier's copy doesn't. Length isn't the goal, but under ${THIN_PRODUCT_WORDS} words rarely covers it.`,
            "Don't paste the same paragraph across variants. Give each variant its own line on what changes.",
          ],
          expect:
            "More searches and impressions per product page within 4 to 8 weeks, shown in the Pages screen.",
          priority: Math.min(80, 52 + Math.round(thin.length / 5)),
        },
        `Under ${THIN_PRODUCT_WORDS} words of readable text each.`,
      ),
    );
  }

  const noAlt = products.filter((p) => p.imagesMissingAlt > 0);
  if (noAlt.length > 0) {
    const total = noAlt.reduce((sum, p) => sum + p.imagesMissingAlt, 0);
    out.push(
      group(
        noAlt,
        {
          key: "onpage:store:product-alt",
          category: "onpage",
          type: "product_alt",
          title: `${total} product images have no alt text`,
          detail:
            "Google Images and Lens read the file name, the alt text and the words around a picture. Products are found this way, and the alt text is also what screen readers say.",
          steps: [
            "Write a plain description for each main image: brand, product, and what's visible. No keyword lists.",
            "Rename files with the product name instead of IMG_1234 when you upload new ones.",
            "Keep decorative images, such as icons and dividers, with empty alt text on purpose.",
          ],
          expect:
            "Image search impressions for product pages should rise over the next 1 to 2 months (Search Console, Performance, Search type: Image).",
          priority: Math.min(70, 45 + Math.round(noAlt.length / 8)),
        },
        `${total} images across ${noAlt.length} pages have empty alt text.`,
      ),
    );
  }

  const orphans = products.filter((p) => p.inbound === 0);
  if (orphans.length > 0) {
    out.push(
      group(
        orphans,
        {
          key: "links:store:orphan-products",
          category: "links",
          type: "product_links",
          title: `${orphans.length} product pages have no links pointing to them`,
          detail:
            "Pages that nothing links to are found late and treated as unimportant. A product should sit in at least one collection and be linked from related products.",
          steps: [
            "Add each product to the collection it belongs to, and check the collection page shows all its products, not only the first page.",
            "Link related products to each other, such as the same product in other sizes, or a bundle that includes it.",
            "Mention the product, with a link, in the blog or guide that answers the question it solves.",
          ],
          expect:
            "Inbound links per product page go above zero, and the product starts to be crawled and indexed sooner.",
          priority: Math.min(76, 50 + Math.round(orphans.length / 5)),
        },
        "Counted from the pages the site read could reach, so a capped read can overstate this.",
      ),
    );
  }
  return out;
}
