import type { GoogleCastSnapshot } from '@kromatv/core';

/** What the SDK told the bridge; `available` is derived from it. */
export type CastFacts = Omit<GoogleCastSnapshot, 'available'>;

/** The bridge's one snapshot: `read` hands out the same object until a write
 *  changes what it holds, so it can feed `useSyncExternalStore`. */
export interface SnapshotStore {
  read(): GoogleCastSnapshot;
  write(facts: Partial<CastFacts>): void;
  listen(listener: () => void): () => void;
}

const EMPTY: GoogleCastSnapshot = { available: false, devices: [], connected: null, media: null };

function kept<T>(was: T, next: T | undefined): T {
  return next === undefined || JSON.stringify(was) === JSON.stringify(next) ? was : next;
}

/** A store holding no device, no session and no media. */
export function createSnapshotStore(): SnapshotStore {
  let current = EMPTY;
  const listeners = new Set<() => void>();

  return {
    read: () => current,
    write(facts) {
      const devices = kept(current.devices, facts.devices);
      const connected = kept(current.connected, facts.connected);
      const media = kept(current.media, facts.media);
      if (
        devices === current.devices &&
        connected === current.connected &&
        media === current.media
      ) {
        return;
      }
      current = { available: devices.length > 0 || connected !== null, devices, connected, media };
      for (const listener of listeners) {
        listener();
      }
    },
    listen(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
