import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { TrialApp } from '../apps/app';
import { sentenceOf } from '../list';
import type { Viewer } from '../viewers/viewer';
import type { Check, Outcome } from './check';
import { AT_HOME } from './titles';

const LONGEST_MS = 240_000;
const OPENS_MS = 600_000;
const BACK_MS = 60_000;
const PICTURE_MS = 30_000;
const NOTE_LETTERS = 800;

/** A person in front of an app, and the folder its marks and pictures go in. */
export interface Trial {
  readonly viewer: Viewer;
  readonly folder: string;
}

function atMost<T>(longestMs: number, work: Promise<T>): Promise<T> {
  return Promise.race([
    work,
    new Promise<never>((_, fail) => {
      setTimeout(
        () => fail(new Error(`not done after ${longestMs / 1000} seconds`)),
        longestMs,
      ).unref();
    }),
  ]);
}

function inShort(error: unknown): string {
  const words = error instanceof Error ? error.message : String(error);
  return words.slice(0, NOTE_LETTERS);
}

async function pictureOf(app: TrialApp, folder: string, id: string): Promise<string | undefined> {
  const picture = `${id}.png`;
  try {
    await atMost(PICTURE_MS, app.picture(join(folder, picture)));
    return picture;
  } catch {
    return undefined;
  }
}

async function wordsOf(viewer: Viewer, file: string): Promise<void> {
  try {
    writeFileSync(file, (await atMost(PICTURE_MS, viewer.texts())).join('\n'));
  } catch (error) {
    writeFileSync(file, `Nothing could be read: ${inShort(error)}`);
  }
}

async function reopen(viewer: Viewer): Promise<void> {
  try {
    await atMost(BACK_MS, viewer.app.reopen());
    await viewer.see(AT_HOME, BACK_MS);
  } catch {
    return;
  }
}

async function startOver(viewer: Viewer): Promise<void> {
  try {
    await atMost(OPENS_MS, viewer.app.open());
    await viewer.arrive();
  } catch {
    return;
  }
}

async function tryOnce(trial: Trial, check: Check, tries: number): Promise<Outcome> {
  const { id } = check;
  const began = Date.now();
  const longest = check.needed === true ? OPENS_MS : LONGEST_MS;
  const outcome = await atMost(longest, check.run(trial.viewer)).then(
    (note) => ({ passed: true, note }),
    (error: unknown) => ({ passed: false, note: inShort(error) }),
  );
  const seconds = Math.round((Date.now() - began) / 100) / 10;
  const picture = await pictureOf(
    trial.viewer.app,
    trial.folder,
    outcome.passed ? id : `${id}-failed-${tries}`,
  );
  if (!outcome.passed) {
    await wordsOf(trial.viewer, join(trial.folder, `${id}-failed-${tries}.txt`));
  }
  return { id, ...outcome, seconds, tries, picture };
}

async function tryOne(trial: Trial, check: Check): Promise<Outcome> {
  const first = await tryOnce(trial, check, 1);
  if (first.passed || check.once === true) {
    return first;
  }
  say(trial, first);
  await (check.needed === true ? startOver(trial.viewer) : reopen(trial.viewer));
  const second = await tryOnce(trial, check, 2);
  if (!second.passed) {
    await reopen(trial.viewer);
  }
  return second;
}

function say({ viewer }: Trial, { id, passed, seconds, note }: Outcome): void {
  const detail = note === undefined ? '' : `\n    ${note}`;
  process.stdout.write(
    `${passed ? '✓' : '✗'} ${viewer.app.name}: ${sentenceOf(id)} (${seconds} s)${detail}\n`,
  );
}

function notTried({ id }: Check): Outcome {
  return { id, passed: false, seconds: 0, tries: 0, note: 'Not tried: a check before it failed.' };
}

async function tryNext(
  trial: Trial,
  checks: readonly Check[],
  done: Outcome[],
): Promise<Outcome[]> {
  const [check, ...rest] = checks;
  if (check === undefined) {
    return done;
  }
  const outcome = await tryOne(trial, check);
  const isStuck = check.needed === true && !outcome.passed;
  const all = [...done, outcome, ...(isStuck ? rest.map(notTried) : [])];
  say(trial, outcome);
  writeFileSync(
    join(trial.folder, 'marks.json'),
    JSON.stringify({ app: trial.viewer.app.name, outcomes: all }, null, 2),
  );
  return isStuck ? all : tryNext(trial, rest, all);
}

/** Runs `checks` one after the other on one app, a failed one twice, and writes `marks.json`
 * and a picture of each. */
export function tryAll(trial: Trial, checks: readonly Check[]): Promise<Outcome[]> {
  mkdirSync(trial.folder, { recursive: true });
  return tryNext(trial, checks, []);
}
