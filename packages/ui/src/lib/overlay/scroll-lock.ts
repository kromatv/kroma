export function useScrollLock(_locked: boolean): void {
  // Native scrolling lives in ScrollViews an overlay covers, so there is nothing to lock.
}

/** Native has no document to lock. */
export function createScrollLock() {
  return { hold: () => () => {} };
}
