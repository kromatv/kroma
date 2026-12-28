import { along, between, eased, mix } from './numbers';
import { SPINS } from './shaders/writing';
import { FLIES, NOTES } from './tune';

/** When the six arms come in, to wind up into the wheel. */
const COMES = 1.32;

/** When the arms have closed the wheel. */
const CLOSED = 1.92;

/** When the light of the first letter lands on it. Its note sounds at 2.77, when half of it is there to be seen. */
const SOUNDS = 2.71;

/** When the logo stands, on the last note of the sound. */
const STANDS = SOUNDS + NOTES.a;

/** When all is at rest. Until the app is there, the logo breathes from here to where the wheel opens. */
export const RESTS = 4.8;

/** When the wheel begins to open, and what is behind the film shows in it. */
export const OPENS = 5.2;

/** Seconds of the film. */
export const LENGTH = 6.3;

/** How far the beams have flown, slowly at first. */
const RUN = [
  [0, 1.9],
  [0.5, 3],
  [1, 4.9],
  [1.5, 8],
  [1.9, 11.1],
  [2.3, 14],
] as const;

/** How many turns are left until the wheel stands. */
const TURNS = [
  [0, 0.98],
  [0.9, 0.84],
  [1.92, 0.42],
  [2.8, 0.19],
  [3.9, 0.02],
  [4.5, 0],
] as const;

/** How far the logo is turned to one side, in how much deeper it is for each unit of its drawing. */
const SWING = [
  [1.4, 0.0016],
  [2.5, 0.0013],
  [4.3, 0],
] as const;

/** Where the colours of the wheel begin, from its middle at 0 to its rim at 1. */
const FILLS = [
  [OPENS, 0.3409],
  [OPENS + 0.5, 0.86],
  [LENGTH, 0.95],
] as const;

/** Where the outer ends of the arms are, from the wheel at 1 to past the edge of the screen at 0. */
const ENDS = [
  [1.7, 0],
  [2.8, 1 - 1 / 6 / SPINS],
] as const;

/** The strength of what bursts as the logo stands, and is gone the sooner the smaller `lasts`. */
const burst = (t: number, rise: number, lasts: number) =>
  t < STANDS ? eased(t, STANDS - rise, STANDS) : Math.exp((STANDS - t) / lasts);

/** How far everything still has to turn until the wheel stands. */
const turnAt = (t: number) => along(TURNS, t) * 2 * Math.PI;

function lightsAt(t: number) {
  const cooling = 1 - eased(t, STANDS + 0.35, STANDS + 0.8);
  return {
    streak: [along(RUN, t), 0.2 + 0.42 * eased(t, 0.4, 1.87), turnAt(t)],
    flying: [t < 2.4 ? 1 : 0],
    ring: [
      along(ENDS, t),
      turnAt(t),
      t > COMES ? cooling * mix(0.15, 1, eased(t, 1.45, 1.8)) : 0,
      between(t, COMES, CLOSED) + between(t, CLOSED, 2.7),
    ],
    thread: [t - SOUNDS + FLIES, t > SOUNDS - FLIES ? cooling : 0, 0.2],
  };
}

function airAt(t: number) {
  const thumps = 0.5 * burst(t, 0.3, 0.35);
  const dust = eased(t, CLOSED + 0.5, CLOSED + 1.1) * (1 - eased(t, STANDS + 0.05, STANDS + 0.8));
  return {
    air: [
      17 + 17 * eased(t, 1.8, 2.5) + 24 * eased(t, STANDS - 0.4, STANDS) + 16 * thumps,
      eased(t, 0, 0.8),
      Math.min(t, RESTS) + Math.max(0, t - OPENS),
      0.7 * dust,
    ],
    dust: [dust],
    drag1: [0.0032, 0],
    drag2: [0.022, 0.03],
    drag3: [0.13, 0.112],
  };
}

/** How strongly it breathes while it waits for the app. */
const breathAt = (t: number) => between(t, RESTS, OPENS) * (1 - eased(t, OPENS, OPENS + 0.6));

function logoAt(t: number) {
  const melted = 1 - eased(t, CLOSED, CLOSED + 0.9);
  const there = eased(t, CLOSED - 0.06, CLOSED + 0.2);
  const turn = (turnAt(t) * 6) / (2 * Math.PI);
  const cold = 3.2 * between(t, STANDS + 0.3, STANDS + 0.85);
  const lit = Math.max(0, t - SOUNDS);
  const door = eased(t, OPENS, OPENS + 0.5);
  const cooled = 1 - 0.68 * eased(t, STANDS + 0.25, RESTS);
  const glow = 0.95 * cooled * (1 - 0.5 * door) + 0.22 * breathAt(t);
  return {
    ink: [lit, cold, 1],
    glow: [lit, 0, glow],
    wheel: [along(FILLS, t), 1 - eased(t, OPENS, OPENS + 0.8), Math.max(melted, door), turn],
    door: [along(FILLS, t), eased(t, OPENS, OPENS + 0.35)],
    lit: [there],
    full: [1, 0.7 * (1 - door), there],
    much: [glow, 0.7 * (1 - door), there],
  };
}

const numbersAt = (t: number) => ({ on: [1], ...lightsAt(t), ...airAt(t), ...logoAt(t) });

/** A second of the film. */
export interface Scene {
  /** The numbers that are the same on every screen. */
  numbers: ReturnType<typeof numbersAt>;
  /** How far the logo is turned to one side. */
  swing: number;
  /** How strong the light behind the logo is. */
  behind: number;
  /** How far the middle of it all moved to where the wheel will be. */
  aside: number;
  /** How far the wheel has opened, from the logo at 0 to past the edges of the screen at 1. */
  opens: number;
}

/** Everything that changes, in a second of the film. */
export const sceneAt = (t: number): Scene => ({
  numbers: numbersAt(t),
  swing: along(SWING, t),
  behind: 0.34 * burst(t, 0.5, 0.4) * (1 - eased(t, STANDS + 0.4, RESTS)) + 0.12 * breathAt(t),
  aside: eased(t, 1.75, 2.7) * (1 - eased(t, OPENS, OPENS + 0.9)),
  opens: between(t, OPENS, LENGTH) ** 1.3,
});
