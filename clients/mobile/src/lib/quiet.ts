import type { QueryClient } from '@tanstack/react-query';

const LONGEST_WAIT_MS = 2000;

function idle(): Promise<void> {
  return new Promise((resolve) => {
    if (globalThis.requestIdleCallback) {
      globalThis.requestIdleCallback(() => resolve(), { timeout: LONGEST_WAIT_MS });
    } else {
      setTimeout(resolve);
    }
  });
}

function answered(queries: QueryClient): Promise<void> {
  return new Promise((resolve) => {
    const stop = queries.getQueryCache().subscribe(() => check());
    const check = () => {
      if (queries.isFetching() === 0) {
        stop();
        resolve();
      }
    };
    check();
  });
}

/** Waits until the page being opened has asked for what it shows, has its
 *  answers and is drawn, so what the app reads ahead of time never runs before
 *  what the reader is waiting for. */
export async function onceQuiet(queries: QueryClient): Promise<void> {
  await idle();
  await answered(queries);
  await idle();
}
