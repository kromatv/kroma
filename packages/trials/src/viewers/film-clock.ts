import { playing } from '../server/owner';
import { readLargeWords, readWords, type Word } from '../read/words';
import { read, readLarge } from './eyes';
import { until } from './patience';
import type { Viewer } from './viewer';

const CLOCK = /(\d\d)[:.\s]+(\d\d)[:.\s]+(\d\d[.,]\d)/;
const FILM_MS = 40_000;

type Watcher = Pick<Viewer, 'app' | 'house'>;

function secondsIn(words: string): number | undefined {
  const [, hours, minutes, seconds] = CLOCK.exec(words) ?? [];
  return seconds === undefined
    ? undefined
    : Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds.replace(',', '.'));
}

async function toldByApp({ house }: Watcher): Promise<number | undefined> {
  const [film] = await playing(house.owner);
  return film === undefined ? undefined : Math.floor(film.positionMs / 1000);
}

/** The second the picture of a trial film is at, read off the clock it carries, when it shows one.
 * Where a film cannot be seen, the one the app tells its server. */
export async function filmClock(viewer: Watcher): Promise<number | undefined> {
  if (viewer.app.filmUnseen?.() !== undefined) {
    return toldByApp(viewer);
  }
  const seconds = secondsIn(await read(viewer.app)) ?? secondsIn(await readLarge(viewer.app));
  return seconds === undefined ? undefined : Math.floor(seconds);
}

/** The moment of the film the PNG at `picture` shows, in seconds, to a tenth. */
export function momentIn(picture: string): number | undefined {
  const said = (words: readonly Word[]) => secondsIn(words.map(({ text }) => text).join(' '));
  return said(readLargeWords(picture)) ?? said(readWords(picture));
}

/** Waits until the film is at `second` or later, and gives where it is. */
export function untilFilmIsAt(
  viewer: Watcher,
  second: number,
  longestMs = FILM_MS,
): Promise<number> {
  let last: number | undefined;
  const reached = async () => {
    last = (await filmClock(viewer)) ?? last;
    return last !== undefined && last >= second ? last : undefined;
  };
  return until(`the film at ${second} seconds`, longestMs, reached).catch((error: unknown) => {
    throw new Error(`${String(error)}. It was last at ${last ?? 'no'} seconds`);
  });
}
