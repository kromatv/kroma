import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TrialApp } from '../apps/app';
import {
  readFootWords,
  readLargeWords,
  readNumber,
  readSmallWords,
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

/** Waits until the picture of the app says `words`, and gives all it says with the part they matched. */
export function untilItSays(app: TrialApp, words: RegExp, longestMs = 20_000): Promise<string> {
  let last = '';
  const look = async () => {
    last = await read(app);
    return words.exec(last)?.[0] ?? words.exec(await readLarge(app))?.[0];
  };
  return until(`"${words.source}" on screen`, longestMs, look).catch((error: unknown) => {
    throw new Error(`${String(error)}. It says: ${last.slice(0, 300)}`);
  });
}
