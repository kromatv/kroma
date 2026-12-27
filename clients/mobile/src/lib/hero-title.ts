const SIZES = [40, 36, 32, 28] as const;
const ONE_LINE_FLOOR = 32;
export const HERO_TITLE_SMALLEST = 28;
const NARROW_EM = 0.56;
const WIDE_EM = 1;
const WIDE_FROM = 0x2e80;
const SAFE_SHARE = 0.92;

export interface HeroTitle {
  text: string;
  size: number;
}

const glyphEm = (glyph: string) =>
  Number(glyph.codePointAt(0)) >= WIDE_FROM ? WIDE_EM : NARROW_EM;

const ems = (text: string) => Array.from(text).reduce((sum, glyph) => sum + glyphEm(glyph), 0);

const widest = (lines: readonly string[]) => Math.max(...lines.map(ems));

function splitAt(words: readonly string[], at: number): string[] {
  return [words.slice(0, at).join(' '), words.slice(at).join(' ')];
}

function balancedLines(title: string): string[] {
  const words = title.split(' ');
  let best = [title];
  for (let at = 1; at < words.length; at += 1) {
    const lines = splitAt(words, at);
    if (best.length === 1 || widest(lines) < widest(best)) {
      best = lines;
    }
  }
  return best;
}

/** How a title page sets `title` in a column `column` wide: on one line at the
 *  largest size it fits down to 32, else on two lines broken at the space that
 *  leaves them closest in length, at the largest size the longer one fits. */
export function heroTitle(title: string, column: number): HeroTitle {
  const room = column * SAFE_SHARE;
  const whole = ems(title);
  const single = SIZES.find((size) => size >= ONE_LINE_FLOOR && whole * size <= room);
  if (single !== undefined) {
    return { text: title, size: single };
  }
  const lines = balancedLines(title);
  const longest = widest(lines);
  const size = SIZES.find((candidate) => longest * candidate <= room) ?? HERO_TITLE_SMALLEST;
  return { text: lines.join('\n'), size };
}
