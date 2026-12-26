import { KROMA_WHEEL_COLORS } from '#ui/lib/brand/wheel-paths';

export type Tone = readonly [red: number, green: number, blue: number];

function toneOf(hex: string): Tone {
  const channel = (i: number) => Number.parseInt(hex.slice(i, i + 2), 16) / 255;
  return [channel(1), channel(3), channel(5)];
}

export const GOLD: Tone = [0.95, 0.72, 0.24];
export const IVORY: Tone = toneOf('#F4F3F0');

const WHITE: Tone = [1, 1, 1];

/** The colours of the wheel, clockwise from the top. */
export const WHEEL: readonly Tone[] = KROMA_WHEEL_COLORS.map(toneOf);

const wheelTone = (i: number): Tone => WHEEL[i % WHEEL.length] ?? WHITE;

function deeper([red, green, blue]: Tone, by: number): Tone {
  return [red ** by * 1.05, green ** by * 1.05, blue ** by * 1.05];
}

/** A colour of the wheel as light has it: deeper. */
export const lightTone = (i: number): Tone => deeper(wheelTone(i), 1.35);

/** The same for wide light, which has more of itself beside and behind it. */
export const deepTone = (i: number): Tone => deeper(wheelTone(i), 2.1);

export type Letter = 'k' | 'r' | 'm' | 'a';

const LETTERS: Readonly<Record<Letter, number>> = { k: 4, r: 5, m: 0, a: 1 };

/** The colour of the wheel that writes a letter. */
export const letterTone = (letter: Letter): Tone => lightTone(LETTERS[letter]);

/** The same for the satin that comes to write it. */
export const deepLetterTone = (letter: Letter): Tone => deepTone(LETTERS[letter]);
