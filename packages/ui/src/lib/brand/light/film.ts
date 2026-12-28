import type { FilmPicture, GlFilm } from '@kromatv/gl-film';
import { LENGTH, OPENS, RESTS, type Scene, sceneAt } from './score';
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

/** The lists of numbers of a moment, in their order. */
export type Moment = Scene['numbers'] & ReturnType<typeof seenOn>;

function momentsOf(wide: number, high: number): (t: number) => Moment {
  const stage = stageOf(wide, high);
  return (t) => {
    const scene = sceneAt(t);
    return { ...scene.numbers, ...seenOn(stage, scene) };
  };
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
  const momentAt = momentsOf(wide, high);
  const count = Math.ceil(LENGTH * RATE) + 1;
  const numbers = Array.from({ length: count }, (_, i) =>
    Object.values(momentAt(i / RATE)).flat(),
  ).flat();
  return {
    seconds: LENGTH,
    rest: { from: RESTS, to: OPENS, swing: BREATH },
    rate: RATE,
    stride: numbers.length / count,
    moments: Float32Array.from(numbers),
    hardest: HARDEST,
    programs: Object.values(PROGRAMS),
    bodies: Object.values(BODIES).map((make) => make()),
    pictures: picturesOf(wide, high),
    steps: steps(momentAt(0)),
  };
}
