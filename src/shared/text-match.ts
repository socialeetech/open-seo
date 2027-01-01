// Comparing what someone searched for with what a page says, word by word.

const FILLER = new Set("a an and for in is of on or the to with".split(" "));

export const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 1 && !FILLER.has(w));

/** "sleeves" and "sleeve", "stories" and "story" are the same word here. */
const stem = (word: string) =>
  word
    .replace(/(?<=.{2}[^s])s$/, "")
    .replace(/(?<=.{3})e$/, "")
    .replace(/(?<=.{3})y$/, "i");

/** The words of `wanted` that `text` doesn't have. */
export function missingWords(wanted: string, text: string): string[] {
  const found = new Set(wordsOf(text).map(stem));
  return wordsOf(wanted).filter((w) => !found.has(stem(w)));
}
