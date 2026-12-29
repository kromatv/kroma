import type { FilmBlend, FilmBody, FilmStep } from '@kromatv/gl-film';
import { STREAK, streaks } from './beams';
import type { Moment } from './film';
import { letters } from './lettering';
import { RING, ring } from './lights';
import { FLAT, unseen } from './mesh';
import * as AIR from './shaders/air';
import { BAND_FS, STREAK_VS } from './shaders/bands';
import { DOOR_FS, LETTER_FS, LETTER_VS, WHEEL_FS, WHEEL_VS } from './shaders/logo';
import { RING_VS, THREAD_VS } from './shaders/writing';
import { THREAD, threads } from './threads';

export const PROGRAMS = {
  streak: { vertex: STREAK_VS, fragment: BAND_FS },
  ring: { vertex: RING_VS, fragment: BAND_FS },
  thread: { vertex: THREAD_VS, fragment: BAND_FS },
  letter: { vertex: LETTER_VS, fragment: LETTER_FS },
  wheel: { vertex: WHEEL_VS, fragment: WHEEL_FS },
  door: { vertex: WHEEL_VS, fragment: DOOR_FS },
  ray: { vertex: AIR.RAY_VS, fragment: AIR.RAY_FS },
  first: { vertex: AIR.DOWN_VS, fragment: AIR.FIRST_FS },
  down: { vertex: AIR.DOWN_VS, fragment: AIR.DOWN_FS },
  up: { vertex: AIR.UP_VS, fragment: AIR.UP_FS },
  room: { vertex: AIR.ROOM_VS, fragment: AIR.ROOM_FS },
  air: { vertex: AIR.AIR_VS, fragment: AIR.AIR_FS },
} as const;

export const BODIES = {
  flat: (): FilmBody => FLAT,
  streaks,
  ring,
  threads,
  letters,
} as const;

/** The same bodies for the end of the film, where the light that writes the logo is gone. */
export const STANDING: Readonly<Record<keyof typeof BODIES, () => FilmBody>> = {
  ...BODIES,
  streaks: () => unseen(STREAK),
  ring: () => unseen(RING),
  threads: () => unseen(THREAD),
};

/** The pictures whose size is the same on every screen. */
export const PICTURES = { grain: 0, satin: 1 } as const;

/** How often each of the others is halved: those that shrink the film, those that spread
 *  its glow, those that drag it, and the one of the room. */
export const HALVES = [0, 1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 0, 1, 1, 1, 0] as const;

/** How often the film is shrunk for its glow. */
const TIMES = [1, 2, 3, 4, 5, 6] as const;

const [SMALL, SPREAD, LAMP, ROOM] = [2, 9, 14, 18];
const SCREEN = -1;

interface Cue {
  program: keyof typeof PROGRAMS;
  body: keyof typeof BODIES;
  /** The list of numbers that says how strong it is, and which of them. */
  power: readonly [name: keyof Moment, place: number];
  /** What the program calls each list of numbers. */
  tells: Readonly<Record<string, keyof Moment>>;
  reads?: Readonly<Record<string, number>>;
  blend?: FilmBlend;
}

const EYE = { uLens: 'lens', uShift: 'shift' } as const;
const SATIN = { uSatin: PICTURES.satin } as const;
const ON_LOGO = { ...EYE, uPlace: 'place' } as const;
const ON_WHEEL = { ...EYE, uPlace: 'gate' } as const;

const BEAMS: readonly Cue[] = [
  {
    program: 'streak',
    body: 'streaks',
    power: ['flying', 0],
    tells: { ...EYE, uStreak: 'streak' },
    reads: SATIN,
    blend: 'screen',
  },
  {
    program: 'ring',
    body: 'ring',
    power: ['ring', 2],
    tells: { ...ON_LOGO, uRing: 'ring' },
    reads: SATIN,
  },
];

/** The logo, as it is on the screen or as it glows. */
const logo = (letters_: keyof Moment, much: keyof Moment): readonly Cue[] => [
  {
    program: 'letter',
    body: 'letters',
    power: ['ink', 0],
    tells: { ...ON_LOGO, uInk: letters_, uHole: 'hole' },
  },
  {
    program: 'door',
    body: 'flat',
    power: ['door', 1],
    tells: { ...ON_WHEEL, uDoor: 'door' },
    blend: 'cut',
  },
  {
    program: 'wheel',
    body: 'flat',
    power: ['lit', 0],
    tells: { ...ON_WHEEL, uWheel: 'wheel', uMuch: much },
  },
  {
    program: 'thread',
    body: 'threads',
    power: ['thread', 1],
    tells: { ...ON_LOGO, uThread: 'thread' },
    reads: SATIN,
    blend: 'screen',
  },
];

/** What throws light into the room. */
const LAMPS: readonly Cue[] = [
  {
    program: 'letter',
    body: 'letters',
    power: ['dust', 0],
    tells: { ...ON_LOGO, uInk: 'ink', uHole: 'hole' },
  },
  {
    program: 'thread',
    body: 'threads',
    power: ['dust', 0],
    tells: { ...ON_LOGO, uThread: 'thread' },
    reads: SATIN,
    blend: 'screen',
  },
];

const ALWAYS = ['on', 0] as const;

const ROOM_CUE: Cue = {
  program: 'room',
  body: 'flat',
  power: ALWAYS,
  tells: { ...EYE, uAir: 'air', uBehind: 'behind' },
  reads: { uGlow: SPREAD, uGrain: PICTURES.grain, uRays: LAMP + 3 },
  blend: 'none',
};

const AIR_CUE: Cue = {
  program: 'air',
  body: 'flat',
  power: ALWAYS,
  tells: { uAir: 'air' },
  reads: { uRoom: ROOM, uGrain: PICTURES.grain },
  blend: 'screen',
};

function shrink(times: number): Cue {
  return {
    program: times === 1 ? 'first' : 'down',
    body: 'flat',
    power: ALWAYS,
    tells: {},
    reads: { uFrom: SMALL + times - 1 },
    blend: 'none',
  };
}

function spread(times: number): Cue {
  const from = times === TIMES.length - 1 ? SMALL + TIMES.length : SPREAD + times;
  return {
    program: 'up',
    body: 'flat',
    power: ALWAYS,
    tells: {},
    reads: { uFrom: from, uOver: SMALL + times },
    blend: 'none',
  };
}

/** Drags the light of the letters out of the middle: a bit, and then those bits far. */
const drag = (times: 1 | 2 | 3): Cue => ({
  program: 'ray',
  body: 'flat',
  power: ['dust', 0],
  tells: { uShift: 'shift', uDrag: `drag${times}` },
  reads: { uFrom: LAMP + times - 1 },
  blend: 'none',
});

const placeOf = (all: object, name: string) => Object.keys(all).indexOf(name);

function stepper(moment: Moment) {
  const lists = Object.values(moment);
  const place = (list: keyof Moment) => lists.slice(0, placeOf(moment, list)).flat().length;
  return (into: number, cues: readonly Cue[]): FilmStep[] =>
    cues.map(({ program, body, power, tells, reads = {}, blend = 'over' }, i) => ({
      program: placeOf(PROGRAMS, program),
      body: placeOf(BODIES, body),
      into,
      isFirst: i === 0,
      blend,
      reads: Object.entries(reads),
      power: place(power[0]) + power[1],
      numbers: Object.entries(tells).map(([name, list]) => {
        const long = moment[list].length;
        const size = Math.min(long, 4);
        return { name, size, count: long / size, from: place(list) };
      }),
    }));
}

/** What each frame draws: the film small, its glow, and the film again on top of that. */
export function steps(moment: Moment): FilmStep[] {
  const step = stepper(moment);
  return [
    ...step(SMALL, [...BEAMS, ...logo('glow', 'much')]),
    ...TIMES.flatMap((times) => step(SMALL + times, [shrink(times)])),
    ...[5, 4, 3, 2].flatMap((times) => step(SPREAD + times - 1, [spread(times)])),
    ...step(SPREAD, [spread(1)]),
    ...step(LAMP, LAMPS),
    ...([1, 2, 3] as const).flatMap((times) => step(LAMP + times, [drag(times)])),
    ...step(ROOM, [ROOM_CUE]),
    ...step(SCREEN, [...BEAMS, AIR_CUE, ...logo('ink', 'full')]),
  ];
}
