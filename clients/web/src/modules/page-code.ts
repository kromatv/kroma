import { lazy } from 'react';

const fetches = new WeakMap<object, () => Promise<void>>();

function answered<T>(value: T): Promise<T> {
  // oxlint-disable-next-line unicorn/no-thenable -- React draws a lazy component at once when `then` calls back at once
  return Object.assign(Promise.resolve(value), { then: (take: (value: T) => void) => take(value) });
}

/** React's `lazy` as a module bundle gets it from the host. What
 *  {@link fetchPageCode} fetched is drawn at once: React holds what comes out of
 *  a loading state for 300 ms. */
export const lazyInModule: typeof lazy = (load) => {
  let fetched: ReturnType<typeof load> | undefined;
  const made = lazy(() => fetched ?? load());
  fetches.set(made, async () => {
    fetched = answered(await load());
  });
  return made;
};

/** Fetches the code of a page a module made with `lazy`, ahead of drawing it. A
 *  page that cannot be fetched is left to whoever opens it. */
export async function fetchPageCode(page: object): Promise<void> {
  await fetches
    .get(page)?.()
    .catch(() => undefined);
}
