import { setTimeout } from 'node:timers/promises';
const ASK_EVERY_MS = 300;

/** Asks until `answer` is something, and throws "never saw `what`" once `longestMs` have passed. */
export async function until<T>(
  what: string,
  longestMs: number,
  answer: () => Promise<T | undefined>,
): Promise<T> {
  const deadline = Date.now() + longestMs;
  while (true) {
    const found = await answer();
    if (found !== undefined) {
      return found;
    }
    if (Date.now() > deadline) {
      throw new Error(`never saw ${what}, after ${Math.round(longestMs / 1000)} seconds`);
    }
    await setTimeout(ASK_EVERY_MS);
  }
}
