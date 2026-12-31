import { setTimeout } from 'node:timers/promises';

const ASK_EVERY_MS = 300;

async function askUntil<T>(
  deadline: number,
  answer: () => Promise<T | undefined>,
): Promise<T | undefined> {
  const found = await answer();
  if (found !== undefined || Date.now() > deadline) {
    return found;
  }
  await setTimeout(ASK_EVERY_MS);
  return askUntil(deadline, answer);
}

/** Asks until `answer` is something, and throws "never saw `what`" once `longestMs` have passed. */
export async function until<T>(
  what: string,
  longestMs: number,
  answer: () => Promise<T | undefined>,
): Promise<T> {
  const found = await askUntil(Date.now() + longestMs, answer);
  if (found === undefined) {
    throw new Error(`never saw ${what}, after ${Math.round(longestMs / 1000)} seconds`);
  }
  return found;
}

/** Asks up to `most` times until `isDone`, and says whether it was. */
export async function tryUpTo(most: number, isDone: () => Promise<boolean>): Promise<boolean> {
  return most > 0 && ((await isDone()) || tryUpTo(most - 1, isDone));
}
