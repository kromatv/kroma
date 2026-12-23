const WIDE =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u3000-\u303f\uff01-\uff60]/gu;

const EXTRA_WIDTH = 0.9;

const LEAST = 6;

const ONE_LINE = 14;

const widthOf = (word: string) => word.length + EXTRA_WIDTH * (word.match(WIDE) ?? []).length;

const breaksAnywhere = (title: string) => !title.includes(' ') && widthOf(title) > ONE_LINE;

/** How many letters wide the longest word of a title is, which is what limits its size. */
export function lettersOf(title: string): number {
  if (breaksAnywhere(title)) {
    return LEAST;
  }
  return Math.max(LEAST, ...title.split(/\s+/).map(widthOf));
}
