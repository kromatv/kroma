import type { FilmRest, GlFilm } from './film';

/**
 * The second of the film to show when it has played for `played` seconds, and may end since it had
 * for `freed`. One that may end before it comes to its rest does not stop there.
 */
export function secondAt({ from, to, swing }: FilmRest, played: number, freed: number): number {
  const rested = Math.min(played, freed) - from;
  if (rested <= 0) {
    return played;
  }
  const part = (1 - Math.cos((2 * Math.PI * rested) / swing)) / 2;
  return from + (to - from) * part + Math.max(0, played - freed);
}

/** Writes the numbers of a second of the film into `now`, in between those of the two moments around it. */
export function readMoment(film: GlFilm, seconds: number, now: Float32Array): void {
  const { moments, stride, rate } = film;
  const last = moments.length / stride - 1;
  const at = Math.min(Math.max(seconds * rate, 0), last);
  const first = Math.floor(at);
  const from = first * stride;
  const to = Math.min(first + 1, last) * stride;
  const part = at - first;
  for (let i = 0; i < stride; i++) {
    const a = moments[from + i] ?? 0;
    now[i] = a + ((moments[to + i] ?? 0) - a) * part;
  }
}
