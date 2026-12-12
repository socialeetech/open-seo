import { z } from "zod";
import { AppError } from "@/server/lib/errors";

// Reads a WordPress site's public REST API. Shared by the edit sync and the
// site scan. Only published content is public, so drafts never appear, and no
// password is needed or stored.

export const TYPES = ["posts", "pages", "product"] as const;
const PER_PAGE = 50;
const FETCH_TIMEOUT_MS = 15_000;

const wpItemSchema = z.object({
  id: z.number(),
  link: z.string(),
  date: z.string(),
  modified: z.string(),
  title: z.object({ rendered: z.string().optional() }).optional(),
  content: z.object({ rendered: z.string().optional() }).optional(),
  yoast_head_json: z
    .object({
      title: z.string().optional(),
      description: z.string().optional(),
    })
    .passthrough()
    .optional(),
});
export type WpItem = z.infer<typeof wpItemSchema>;

type Fetched = { items: WpItem[]; capped: boolean };

export async function fetchType(
  origin: string,
  type: (typeof TYPES)[number],
  since: string | null,
  budget: number,
): Promise<Fetched> {
  const items: WpItem[] = [];
  let capped = false;
  for (let page = 1; ; page++) {
    const params = new URLSearchParams({
      per_page: String(PER_PAGE),
      page: String(page),
      orderby: "modified",
      order: "desc",
      _fields: "id,link,date,modified,title,content,yoast_head_json",
    });
    if (since) params.set("modified_after", `${since}T00:00:00`);
    let response: Response;
    try {
      response = await fetch(`${origin}/wp-json/wp/v2/${type}?${params}`, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
    } catch {
      throw new AppError(
        "INTERNAL_ERROR",
        `Couldn't reach ${origin}. Check the address and that the site is up.`,
      );
    }
    // A site without this content type (no WooCommerce), or past the last page.
    if (response.status === 404 || response.status === 400) break;
    if (!response.ok) {
      throw new AppError(
        "INTERNAL_ERROR",
        `${origin} answered ${response.status} for ${type}. A security plugin may be blocking its public API.`,
      );
    }
    const body: unknown = await response.json();
    if (!Array.isArray(body)) break;
    for (const raw of body) {
      const parsed = wpItemSchema.safeParse(raw);
      if (parsed.success) items.push(parsed.data);
    }
    if (items.length >= budget) {
      capped = true;
      break;
    }
    if (body.length < PER_PAGE) break;
  }
  return { items: items.slice(0, budget), capped };
}
