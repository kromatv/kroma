import { MathUtils } from 'three';

/** One thing in the air: where it is in metres from the feet, and how large, 1 as it was made. */
export interface Floating {
  at: readonly [number, number, number];
  size: number;
  /** Radians. */
  turn?: readonly [number, number, number];
}

/** Everything of one kind in the air at one moment, always as many and in the same order. */
export type Path = (seconds: number) => readonly Floating[];

const TURN = 2 * Math.PI;

/** Something between 0 and 1 that is always the same for one thing. */
function chance(index: number, salt: number): number {
  return MathUtils.euclideanModulo(Math.sin(12.9898 * index + 78.233 * salt) * 43758.5453, 1);
}

function between(from: number, to: number, share: number): number {
  return from + (to - from) * share;
}

/** Small when it comes and when it goes. */
function grown(phase: number): number {
  return Math.min(1, Math.max(0.001, 1.7 * Math.sin(Math.PI * phase)));
}

function many<T>(count: number, make: (index: number) => T): T[] {
  return Array.from({ length: count }, (_, index) => make(index));
}

/** Up on either side of the face, one after the other. */
function rising(count: number, seconds: number): Path {
  const starts = many(count, (index) => ({
    side: index % 2 ? 1 : -1,
    aside: between(0.28, 0.42, chance(index, 1)),
    size: between(0.8, 1.15, chance(index, 2)),
    first: index / count + 0.03 * chance(index, 3),
  }));
  return (now) =>
    starts.map(({ side, aside, size, first }) => {
      const phase = (now / seconds + first) % 1;
      const x = side * (aside + 0.02 * Math.sin(TURN * phase));
      return { at: [x, between(0.3, 0.74, phase), -0.06], size: size * grown(phase) };
    });
}

export const HEARTS = 6;
export const hearts = rising(HEARTS, 3.6);

export const NOTES = 5;
export const notes = rising(NOTES, 3.2);

export const ZEDS = 3;

/** From its head up and away, larger and larger. */
export const zeds: Path = (now) =>
  many(ZEDS, (index) => {
    const phase = (now / 4 + index / ZEDS) % 1;
    return {
      at: [between(0.23, 0.38, phase), between(0.5, 0.68, phase), -0.02],
      size: between(0.5, 1.4, phase) * grown(phase),
    };
  });

export const STARS = 5;

/** Round and round its head. */
export const stars: Path = (now) =>
  many(STARS, (index) => {
    const angle = TURN * (now / 2.4 + index / STARS);
    return {
      at: [0.3 * Math.cos(angle), 0.645 + 0.012 * Math.sin(2 * angle), 0.17 * Math.sin(angle)],
      size: 1,
    };
  });

export const PUFFS = 6;

/** Out of both sides, twice a second. */
export const puffs: Path = (now) =>
  many(PUFFS, (index) => {
    const side = index % 2 ? 1 : -1;
    const phase = (1.6 * now + Math.floor(index / 2) / 3) % 1;
    return {
      at: [side * between(0.28, 0.44, phase), between(0.5, 0.57, phase), -0.02],
      size: between(0.6, 1.2, phase) * grown(phase),
    };
  });

const TWINKLES = [
  [-0.36, 0.6],
  [0.37, 0.52],
  [-0.42, 0.4],
  [0.3, 0.68],
  [0.43, 0.3],
  [-0.22, 0.71],
] as const;

export const SPARKLES = TWINKLES.length;

/** They stay where they are, and come and go. */
export const sparkles: Path = (now) =>
  TWINKLES.map(([x, y], index) => ({
    at: [x, y, -0.05],
    size: 0.625 + 0.375 * Math.sin(TURN * (now / 2.2 + index / SPARKLES)),
  }));

export const QUESTIONS = 1;

export const question: Path = (now) => [
  { at: [0.3, 0.63 + 0.01 * Math.sin((TURN * now) / 2.4), 0], size: 1 },
];

export const CONFETTI = 60;

/** Paper that falls all round it, and turns as it does. */
export const confetti: Path = (now) =>
  many(CONFETTI, (index) => {
    const phase = (now / between(2.6, 4, chance(index, 1)) + chance(index, 2)) % 1;
    const spin = TURN * (phase * (index % 3 ? 2 : 3) + chance(index, 3));
    return {
      at: [
        between(-0.52, 0.52, chance(index, 4)) + 0.02 * Math.sin(spin),
        between(0.95, 0.01, phase),
        between(-0.36, 0.16, chance(index, 5)),
      ],
      size: between(0.75, 1.2, chance(index, 6)) * Math.min(1, 8 * (1 - phase)),
      turn: [spin, 0, TURN * chance(index, 7)],
    };
  });
