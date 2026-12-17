import { sort } from "remeda";
import { z } from "zod";

export const trendsPayloadSchema = z.object({
  top: z
    .array(
      z.object({
        query: z.string(),
        value: z.union([z.number(), z.string()]).nullable(),
      }),
    )
    .default([]),
  rising: z
    .array(
      z.object({
        query: z.string(),
        value: z.union([z.number(), z.string()]).nullable(),
      }),
    )
    .default([]),
});

export const paaPayloadSchema = z.object({
  questions: z.array(z.string()).default([]),
  relatedSearches: z.array(z.string()).default([]),
});

export type IdeaKind = "rising" | "question" | "related" | "top";

export type ContentIdea = {
  idea: string;
  kind: IdeaKind;
  /** The tracked keyword this idea came from. */
  seed: string;
  /** Sort weight, higher first. Only comparable inside one list. */
  score: number;
  /** What to make from it. */
  suggestion: string;
};

export type IdeaSignal = {
  keyword: string;
  source: "trends" | "paa";
  payload: unknown;
};

const SUGGESTION: Record<IdeaKind, string> = {
  rising: "New article or section. Searches for this are growing.",
  question:
    "Answer it in a short FAQ block, or its own post if it needs depth.",
  related: "Cover it inside the main page, or link to a page that does.",
  top: "Check the page already answers it; add a section if not.",
};

/** Google marks fast risers "Breakout"; otherwise the value is a percent. */
function risingScore(value: number | string | null): number {
  if (typeof value === "number") return Math.min(value, 5000);
  if (typeof value === "string") {
    const digits = Number(value.replace(/[^0-9.]/g, ""));
    if (Number.isFinite(digits) && digits > 0) return Math.min(digits, 5000);
    return 5000;
  }
  return 100;
}

function normalise(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Turn raw signals into one deduplicated, ranked list of content ideas. An idea
 * seen under several seeds keeps its strongest form (rising beats question,
 * which beats related, which beats top).
 */
export function buildIdeas(signals: IdeaSignal[]): ContentIdea[] {
  const best = new Map<string, ContentIdea>();
  const rank: Record<IdeaKind, number> = {
    rising: 4,
    question: 3,
    related: 2,
    top: 1,
  };
  const offer = (idea: ContentIdea) => {
    const key = normalise(idea.idea);
    if (!key || key === normalise(idea.seed)) return;
    const held = best.get(key);
    if (
      !held ||
      rank[idea.kind] > rank[held.kind] ||
      (rank[idea.kind] === rank[held.kind] && idea.score > held.score)
    ) {
      best.set(key, idea);
    }
  };

  for (const signal of signals) {
    if (signal.source === "trends") {
      const parsed = trendsPayloadSchema.safeParse(signal.payload);
      if (!parsed.success) continue;
      for (const row of parsed.data.rising) {
        offer({
          idea: row.query,
          kind: "rising",
          seed: signal.keyword,
          score: 1000 + risingScore(row.value),
          suggestion: SUGGESTION.rising,
        });
      }
      for (const row of parsed.data.top) {
        offer({
          idea: row.query,
          kind: "top",
          seed: signal.keyword,
          score: typeof row.value === "number" ? row.value : 0,
          suggestion: SUGGESTION.top,
        });
      }
    } else {
      const parsed = paaPayloadSchema.safeParse(signal.payload);
      if (!parsed.success) continue;
      for (const question of parsed.data.questions) {
        offer({
          idea: question,
          kind: "question",
          seed: signal.keyword,
          score: 500,
          suggestion: SUGGESTION.question,
        });
      }
      for (const related of parsed.data.relatedSearches) {
        offer({
          idea: related,
          kind: "related",
          seed: signal.keyword,
          score: 200,
          suggestion: SUGGESTION.related,
        });
      }
    }
  }
  return sort([...best.values()], (a, b) => b.score - a.score);
}
