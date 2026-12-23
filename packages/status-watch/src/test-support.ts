import type { Feed } from './feed';
import type { Keeper } from './watch';

/** A keeper that holds its feed in memory. */
export function memoryKeeper(held: Feed | null = null): Keeper & { held: () => Feed | null } {
  let feed = held;
  return {
    held: () => feed,
    read: () => Promise.resolve(feed),
    write: (next) => {
      feed = next;
      return Promise.resolve();
    },
  };
}
