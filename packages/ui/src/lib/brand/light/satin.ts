import type { FilmPicture } from '@kromatv/gl-film';
import { chance, ease, mix, within } from './numbers';

const WIDE = 256;
const LONG = 32;

/** The threads that the satin is woven of, from its folds to its hairs: how many lie across, how
 *  often each changes along it, and a number that makes them its own. */
const WEAVES = [
  { count: 3, turns: 2, seed: 1 },
  { count: 9, turns: 3, seed: 40 },
  { count: 26, turns: 4, seed: 90 },
] as const;

/** How bright a thread is there. It is the same at both ends, so that the satin goes on and on. */
function thread(along: number, turns: number, seed: number): number {
  const at = Math.floor(along * turns);
  const from = chance(at + seed * 31);
  return mix(from, chance(((at + 1) % turns) + seed * 31), ease(along * turns - at));
}

const ACROSS = Array.from({ length: WIDE }, (_, i) => i / WIDE);

/** Tells how bright a row of the satin is, dot by dot. */
function weave({ count, turns, seed }: (typeof WEAVES)[number]): (along: number) => number[] {
  const places = ACROSS.map((across) => Math.floor(across * count));
  const parts = ACROSS.map((across, i) => ease(across * count - (places[i] ?? 0)));
  return (along) => {
    const threads = Array.from({ length: count + 1 }, (_, i) =>
      thread(along, turns, seed + i * 7.3),
    );
    return places.map((at, i) => mix(threads[at] ?? 0, threads[at + 1] ?? 0, parts[i] ?? 0));
  };
}

const SEAM = ACROSS.map((across) => Math.exp(-(((across - 0.9) / 0.045) ** 2)));

/** The stuff that wide bands of light are cut from: its light, its crests, how late each of its
 *  threads begins, and how much it hides. */
export function satin(): FilmPicture {
  const dots = new Uint8Array(WIDE * LONG * 4);
  const weaves = WEAVES.map(weave);
  for (let row = 0; row < LONG; row++) {
    const [folds = [], fibres = [], hairs = []] = weaves.map((rowAt) => rowAt(row / LONG));
    SEAM.forEach((seam, i) => {
      const [fold = 0, fibre = 0, hair = 0] = [folds[i], fibres[i], hairs[i]];
      const light = 0.05 + 0.55 * fold + 0.3 * fibre + 0.2 * hair + 0.25 * seam;
      const at = (row * WIDE + i) * 4;
      dots[at] = 255 * within(light);
      dots[at + 1] = 255 * within(Math.max(0, (fold + fibre) * 0.6 - 0.72) + 0.5 * seam);
      dots[at + 2] = 255 * within(0.6 * fibre + 0.4 * hair);
      dots[at + 3] = 255 * within(0.45 + 0.75 * light);
    });
  }
  return { wide: WIDE, tall: LONG, dots, isEndless: true, isFarToo: true };
}
