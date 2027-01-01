import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TrialApp } from '../apps/app';
import {
  readFootWords,
  readLargeWords,
  readNumber,
  readSmallWords,
  readTopWords,
  readWords,
  type Word,
} from '../read/words';
import { until } from './patience';

const PICTURE = join(mkdtempSync(join(tmpdir(), 'kroma-trials-eyes-')), 'screen.png');

async function lookAt(app: TrialApp, reading: (picture: string) => Word[]): Promise<string> {
  await app.picture(PICTURE);
  return reading(PICTURE)
    .map(({ text }) => text)
    .join(' ');
}

/** What the picture of the app says now, as one line. */
export function read(app: TrialApp): Promise<string> {
  return lookAt(app, readWords);
}

/** `read`, for a picture whose words that matter are very large. */
export function readLarge(app: TrialApp): Promise<string> {
  return lookAt(app, readLargeWords);
}

/** `read`, for a picture whose words that matter are very small. */
export function readSmall(app: TrialApp): Promise<string> {
  return lookAt(app, readSmallWords);
}

/** `read`, for the line of a film's subtitles, under what the film itself shows. */
export function readFoot(app: TrialApp): Promise<string> {
  return lookAt(app, readFootWords);
}

/** The largest number the picture of the app shows now. */
export async function readCode(app: TrialApp): Promise<string> {
  await app.picture(PICTURE);
  return readNumber(PICTURE);
}

const LONGEST_MS = 20_000;

type Find = (said: string) => string | undefined;

function untilFound(
  words: RegExp,
  longestMs: number,
  look: (find: Find) => Promise<string | undefined>,
): Promise<string> {
  let last = '';
  const find: Find = (said) => {
    last = said;
    return words.exec(said)?.[0];
  };
  return until(`"${words.source}" on screen`, longestMs, () => look(find)).catch(
    (error: unknown) => {
      throw new Error(`${String(error)}. It says: ${last.slice(0, 300)}`);
    },
  );
}

/** Waits until the picture of the app says `words`, and gives the part of it they matched. */
export function untilItSays(app: TrialApp, words: RegExp, longestMs = LONGEST_MS): Promise<string> {
  return untilFound(
    words,
    longestMs,
    async (find) => find(await read(app)) ?? find(await readLarge(app)),
  );
}

/** `untilItSays` for the top of the picture alone, where a search shows what was typed. */
export function untilTopSays(app: TrialApp, words: RegExp): Promise<string> {
  return untilFound(words, LONGEST_MS, async (find) => find(await lookAt(app, readTopWords)));
}
