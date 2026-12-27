import { useSyncExternalStore } from 'react';

/** A page of a server that a link opened the app for. `approved` once the
 *  person agreed to go to that server. */
export interface HeldLink {
  page: URL;
  approved: boolean;
}

function createLinkStore() {
  const listeners = new Set<() => void>();
  let held: HeldLink | null = null;
  return {
    read: () => held,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    hold: (link: HeldLink | null) => {
      held = link;
      for (const listener of listeners) {
        listener();
      }
    },
  };
}

const store = createLinkStore();

/** Keeps `link` until the app can follow it. A newer one takes its place, and
 *  null lets go of it. */
export function holdLink(link: HeldLink | null): void {
  store.hold(link);
}

/** The link waiting to be followed. */
export function useHeldLink(): HeldLink | null {
  return useSyncExternalStore(store.subscribe, store.read);
}
