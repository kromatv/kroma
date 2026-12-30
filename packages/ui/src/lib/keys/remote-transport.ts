import type { Direction } from '@kromatv/spatial-nav';
import type { RemoteKey } from '#ui/lib/keys/remote-keys';
import type { PerfSampler } from '../perf/perf';
import type { RemoteTransportOptions } from './remote-transport-types';
import { createTypists } from './typists';

const HELD_OK_MS = 2000;

type Transport = 'events' | 'host';
export function createRemoteTransport({ enabled }: RemoteTransportOptions) {
  const handlers = new Set<(direction: Direction) => void>();
  const typists = createTypists();
  const remoteKeys = new Set<(key: RemoteKey) => void>();
  let owner: Transport | null = null;
  let okDownAt: number | null = null;
  return {
    enabled,
    typists,
    remoteKeys,
    /** Android repeats a held key as key-downs that do not say they repeat, and sends them to
     * whichever screen has the focus by then. A hold whose key-up never came stops counting after
     * {@link HELD_OK_MS}. */
    okRepeats(): boolean {
      const now = Date.now();
      const held = okDownAt !== null && now - okDownAt < HELD_OK_MS;
      okDownAt = now;
      return held;
    },
    okReleased() {
      okDownAt = null;
    },
    subscribe(handle: (direction: Direction) => void) {
      if (!enabled) {
        return () => {};
      }
      handlers.add(handle);
      return () => {
        handlers.delete(handle);
      };
    },
    stepRing(direction: Direction, from: Transport, perf?: PerfSampler | null) {
      owner ??= from;
      if (owner !== from) {
        return;
      }
      perf?.markPress();
      if (typists.take(direction)) {
        return;
      }
      for (const handle of handlers) {
        handle(direction);
      }
    },
    postRemoteDirection(direction: Direction) {
      for (const handle of handlers) {
        handle(direction);
      }
    },
  };
}
