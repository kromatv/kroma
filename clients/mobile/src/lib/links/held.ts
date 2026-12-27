import { useSyncExternalStore } from 'react';

/** Something the system opened the app for, kept until a screen can take it. */
export interface Held<T> {
  hold: (what: T | null) => void;
  use: () => T | null;
}

/** Keeps the last thing held: a newer one takes its place, null lets go of it. */
export function createHeld<T>(): Held<T> {
  const listeners = new Set<() => void>();
  let held: T | null = null;
  const read = () => held;
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  return {
    hold: (what) => {
      held = what;
      for (const listener of listeners) {
        listener();
      }
    },
    use: () => useSyncExternalStore(subscribe, read),
  };
}
