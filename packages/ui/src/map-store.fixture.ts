import { vi } from 'vitest';

/** A device's store kept in memory, with what it holds in `held`. */
export function mapStore(initial: Readonly<Record<string, string>> = {}) {
  const held = new Map(Object.entries(initial));
  return {
    held,
    getItem: (key: string) => held.get(key) ?? null,
    setItem: (key: string, value: string) => {
      held.set(key, value);
    },
    removeItem: (key: string) => {
      held.delete(key);
    },
  };
}

/** Stands a {@link mapStore} in for the page's `localStorage`, and answers what it holds. */
export function memoryStorage(initial?: Readonly<Record<string, string>>): Map<string, string> {
  const store = mapStore(initial);
  vi.stubGlobal('localStorage', store);
  return store.held;
}
