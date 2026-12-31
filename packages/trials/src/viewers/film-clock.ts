import type { TrialApp } from '../apps/app';
import { read } from './eyes';
import { until } from './patience';

const CLOCK = /(\d\d):(\d\d):(\d\d)[.,]\d/;
const FILM_MS = 40_000;

/** The second the picture of a trial film is at, read off the clock it carries, when it shows one. */
export async function filmClock(app: TrialApp): Promise<number | undefined> {
  const [, hours, minutes, seconds] = CLOCK.exec(await read(app)) ?? [];
  return seconds === undefined
    ? undefined
    : Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
}

/** Waits until the picture of the film is at `second` or later, and gives where it is. */
export function untilFilmIsAt(app: TrialApp, second: number, longestMs = FILM_MS): Promise<number> {
  return until(`the film at ${second} seconds`, longestMs, async () => {
    const at = await filmClock(app);
    return at !== undefined && at >= second ? at : undefined;
  });
}
