import { KROMA_WHEEL_COLORS } from '#ui/lib/brand/wheel-paths';

export type Tone = readonly [red: number, green: number, blue: number];

function toneOf(hex: string): Tone {
  const channel = (i: number) => Number.parseInt(hex.slice(i, i + 2), 16) / 255;
  return [channel(1), channel(3), channel(5)];
}

export const IVORY: Tone = toneOf('#F4F3F0');

/** The colours of the wheel, clockwise from the top. */
export const WHEEL: readonly Tone[] = KROMA_WHEEL_COLORS.map(toneOf);

/** The first of them, where the wheel begins and closes. */
export const TOP = toneOf(KROMA_WHEEL_COLORS[0]);

function deeper([red, green, blue]: Tone, by: number): Tone {
  return [red ** by * 1.05, green ** by * 1.05, blue ** by * 1.05];
}

/** A colour of the wheel as light has it: deeper. */
export const lightTone = (tone: Tone): Tone => deeper(tone, 1.35);

/** The same for wide light, which has more of itself beside and behind it. */
export const deepTone = (tone: Tone): Tone => deeper(tone, 2.1);

export type Letter = 'k' | 'r' | 'm' | 'a';

const [m, a, , , k, r] = KROMA_WHEEL_COLORS;

const LETTERS: Readonly<Record<Letter, Tone>> = {
  k: toneOf(k),
  r: toneOf(r),
  m: toneOf(m),
  a: toneOf(a),
};

/** The colour of the wheel that writes a letter. */
export const letterTone = (letter: Letter): Tone => lightTone(LETTERS[letter]);

/** The same for the satin that comes to write it. */
export const deepLetterTone = (letter: Letter): Tone => deepTone(LETTERS[letter]);
