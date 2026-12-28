import type { FilmPicture } from '@kromatv/gl-film';
import { chance, ease, mix, within } from './numbers';

const WIDE = 256;
const LONG = 32;

/** The threads that the satin is woven of, from its folds to its hairs: how many lie across, how
 *  often each changes along it, and a number that makes them its own. */
const WEAVES = [
  { name: 'fold', count: 3, turns: 2, seed: 1 },
  { name: 'fibre', count: 9, turns: 3, seed: 40 },
  { name: 'hair', count: 26, turns: 4, seed: 90 },
] as const;

/** How bright a thread is there. It is the same at both ends, so that the satin goes on and on. */
function thread(along: number, turns: number, seed: number): number {
  const at = Math.floor(along * turns);
  const from = chance(at + seed * 31);
  return mix(from, chance(((at + 1) % turns) + seed * 31), ease(along * turns - at));
}

/** The dots of a row, from one side to the other. */
const rowOf = () =>
  Array.from({ length: WIDE }, (_, i) => {
    const across = i / WIDE;
    const seam = Math.exp(-(((across - 0.9) / 0.045) ** 2));
    return { across, seam, fold: 0, fibre: 0, hair: 0 };
  });

/** Tells each dot of a row how bright its thread is there. */
function weave(
  row: ReturnType<typeof rowOf>,
  { name, count, turns, seed }: (typeof WEAVES)[number],
) {
  const places = row.map((dot) => {
    const at = Math.floor(dot.across * count);
    return { dot, at, part: ease(dot.across * count - at) };
  });
  return (along: number) => {
    let [last, from, to] = [-1, 0, thread(along, turns, seed)];
    for (const { dot, at, part } of places) {
      if (at > last) {
        [last, from, to] = [at, to, thread(along, turns, seed + (at + 1) * 7.3)];
      }
      dot[name] = mix(from, to, part);
    }
  };
}

/** The stuff that wide bands of light are cut from: its light, its crests, how late each of its
 *  threads begins, and how much it hides. */
export function satin(): FilmPicture {
  const dots = new Uint8Array(WIDE * LONG * 4);
  const row = rowOf();
  const weaves = WEAVES.map((own) => weave(row, own));
  for (let along = 0; along < LONG; along++) {
    weaves.forEach((weaveAt) => weaveAt(along / LONG));
    row.forEach(({ seam, fold, fibre, hair }, i) => {
      const light = 0.05 + 0.55 * fold + 0.3 * fibre + 0.2 * hair + 0.25 * seam;
      const at = (along * WIDE + i) * 4;
      dots[at] = 255 * within(light);
      dots[at + 1] = 255 * within(Math.max(0, (fold + fibre) * 0.6 - 0.72) + 0.5 * seam);
      dots[at + 2] = 255 * within(0.6 * fibre + 0.4 * hair);
      dots[at + 3] = 255 * within(0.45 + 0.75 * light);
    });
  }
  return { wide: WIDE, tall: LONG, dots, isEndless: true, isFarToo: true };
}
