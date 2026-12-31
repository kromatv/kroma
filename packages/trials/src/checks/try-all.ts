import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { TrialApp } from '../apps/app';
import { sentenceOf } from '../list';
import type { Viewer } from '../viewers/viewer';
import type { Check, Outcome } from './check';
import { AT_HOME } from './titles';

const LONGEST_MS = 240_000;
const BACK_MS = 60_000;
const PICTURE_MS = 30_000;
const NOTE_LETTERS = 500;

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

async function reopen({ app, see }: Viewer): Promise<void> {
  try {
    await atMost(BACK_MS, app.reopen());
    await see(AT_HOME, BACK_MS);
  } catch {
    return;
  }
}

async function startOver({ app, arrive }: Viewer): Promise<void> {
  try {
    await atMost(BACK_MS, app.open());
    await arrive();
  } catch {
    return;
  }
}

async function tryOnce(trial: Trial, check: Check, tries: number): Promise<Outcome> {
  const { id } = check;
  const began = Date.now();
  const outcome = await atMost(LONGEST_MS, check.run(trial.viewer)).then(
    (note) => ({ passed: true, note }),
    (error: unknown) => ({ passed: false, note: inShort(error) }),
  );
  const seconds = Math.round((Date.now() - began) / 100) / 10;
  const picture = await pictureOf(
    trial.viewer.app,
    trial.folder,
    outcome.passed ? id : `${id}-failed`,
  );
  if (!outcome.passed) {
    await wordsOf(trial.viewer, join(trial.folder, `${id}-failed.txt`));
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
  console.log(
    `${passed ? '✓' : '✗'} ${viewer.app.name}: ${sentenceOf(id)} (${seconds} s)${detail}`,
  );
}

function notTried({ id }: Check): Outcome {
  return { id, passed: false, seconds: 0, tries: 0, note: 'Not tried: a check before it failed.' };
}

/** Runs `checks` one after the other on one app, a failed one twice, and writes `marks.json`
 * and a picture of each. */
export async function tryAll(trial: Trial, checks: readonly Check[]): Promise<Outcome[]> {
  const { viewer, folder } = trial;
  const outcomes: Outcome[] = [];
  mkdirSync(folder, { recursive: true });
  for (const [at, check] of checks.entries()) {
    const outcome = await tryOne(trial, check);
    outcomes.push(outcome);
    say(trial, outcome);
    const stuck = check.needed === true && !outcome.passed;
    const rest = stuck ? checks.slice(at + 1).map(notTried) : [];
    writeFileSync(
      join(folder, 'marks.json'),
      JSON.stringify({ app: viewer.app.name, outcomes: [...outcomes, ...rest] }, null, 2),
    );
    if (stuck) {
      break;
    }
  }
  return outcomes;
}
