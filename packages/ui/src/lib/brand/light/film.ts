import type { FilmBody, FilmPicture, GlFilm } from '@kromatv/gl-film';
import { LENGTH, OPENS, RESTS, type Scene, sceneAt } from './score';
import { seenOn, stageOf } from './stage';
import { satin } from './satin';
import { BODIES, HALVES, PICTURES, PROGRAMS, STANDING, steps } from './steps';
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

/** In the place of a picture that no moment of a film reads. */
const BLANK: FilmPicture = { wide: 1, tall: 1, dots: new Uint8Array(4), isEndless: true };

/** What of the film is there: all of it, or what is seen of it from where the logo stands. */
interface Part {
  opens: number;
  hardest: number;
  bodies: Readonly<Record<string, () => FilmBody>>;
  satin: () => FilmPicture;
}

const WHOLE: Part = { opens: 0, hardest: HARDEST, bodies: BODIES, satin };
const END: Part = { opens: RESTS, hardest: OPENS, bodies: STANDING, satin: () => BLANK };

function momentsFrom(opens: number, momentAt: (t: number) => Moment): number[][] {
  const numbersAt = (i: number) => Object.values(momentAt(i / RATE)).flat();
  const first = Math.floor(opens * RATE);
  const before = numbersAt(first);
  const count = Math.ceil(LENGTH * RATE) + 1;
  return Array.from({ length: count }, (_, i) => (i > first ? numbersAt(i) : before));
}

function picturesOf(wide: number, high: number, satinOf: Part['satin']): FilmPicture[] {
  const part = SMALL / Math.min(wide, high);
  const halved = (times: number): FilmPicture => ({
    wide: Math.max(2, Math.round((wide * part) / 2 ** times)),
    tall: Math.max(2, Math.round((high * part) / 2 ** times)),
  });
  const own: Record<keyof typeof PICTURES, FilmPicture> = {
    grain: { wide: 64, tall: 64, dots: grain(64), isEndless: true },
    satin: satinOf(),
  };
  return [...Object.values(own), ...HALVES.map(halved)];
}

/** KROMA's brand film for a screen of this shape. One that is not whole is made in a third of the
 *  time, and shows nothing before the logo stands. */
export function lightFilm(wide: number, high: number, { isWhole }: { isWhole: boolean }): GlFilm {
  const part = isWhole ? WHOLE : END;
  const momentAt = momentsOf(wide, high);
  const moments = momentsFrom(part.opens, momentAt);
  return {
    seconds: LENGTH,
    rest: { from: RESTS, to: OPENS, swing: BREATH },
    rate: RATE,
    stride: moments[0]?.length ?? 0,
    moments: Float32Array.from(moments.flat()),
    hardest: part.hardest,
    programs: Object.values(PROGRAMS),
    bodies: Object.values(part.bodies).map((make) => make()),
    pictures: picturesOf(wide, high, part.satin),
    steps: steps(momentAt(0)),
  };
}
