import type { FilmPicture, GlFilm } from '@kromatv/gl-film';
import { LENGTH, OPENS, RESTS, sceneAt } from './score';
import { seenOn, stageOf } from './stage';
import { satin } from './satin';
import { BODIES, HALVES, PICTURES, PROGRAMS, steps } from './steps';
import { chance } from './numbers';

/** Moments in a second of the film. */
const RATE = 30;

/** When the beams cover the most of the screen. */
const HARDEST = 1.6;

/** Seconds of a breath of the logo, while the app is not there. */
const BREATH = 3.4;

/** The shorter side of the picture that the glow is made from. */
const SMALL = 216;

type Row = Readonly<Record<string, readonly number[]>>;

/** Where each list of numbers begins in a moment, and how long it is. */
export type Columns = ReadonlyMap<string, readonly [from: number, long: number]>;

function rowsOf(wide: number, high: number): Row[] {
  const stage = stageOf(wide, high);
  return Array.from({ length: Math.ceil(LENGTH * RATE) + 1 }, (_, i) => {
    const scene = sceneAt(i / RATE);
    return { ...scene.numbers, ...seenOn(stage, scene) };
  });
}

function columnsOf(row: Row): Columns {
  let from = 0;
  return new Map(
    Object.entries(row).map(([name, { length }]) => {
      from += length;
      return [name, [from - length, length] as const];
    }),
  );
}

function grain(side: number): Uint8Array {
  const dots = new Uint8Array(side * side * 4);
  for (let i = 0; i < side * side; i++) {
    dots.fill(255 * chance(i * 0.37), i * 4, i * 4 + 4);
  }
  return dots;
}

function picturesOf(wide: number, high: number): FilmPicture[] {
  const part = SMALL / Math.min(wide, high);
  const halved = (times: number): FilmPicture => ({
    wide: Math.max(2, Math.round((wide * part) / 2 ** times)),
    tall: Math.max(2, Math.round((high * part) / 2 ** times)),
  });
  const own: Record<keyof typeof PICTURES, FilmPicture> = {
    grain: { wide: 64, tall: 64, dots: grain(64), isEndless: true },
    satin: satin(),
  };
  return [...Object.values(own), ...HALVES.map(halved)];
}

/** KROMA's brand film for a screen of this shape. */
export function lightFilm(wide: number, high: number): GlFilm {
  const rows = rowsOf(wide, high);
  const columns = columnsOf(rows[0] ?? {});
  const numbers = rows.flatMap((row) => Object.values(row).flat());
  return {
    seconds: LENGTH,
    rest: { from: RESTS, to: OPENS, swing: BREATH },
    rate: RATE,
    stride: numbers.length / rows.length,
    moments: Float32Array.from(numbers),
    hardest: HARDEST,
    programs: Object.values(PROGRAMS),
    bodies: Object.values(BODIES).map((make) => make()),
    pictures: picturesOf(wide, high),
    steps: steps(columns),
  };
}
