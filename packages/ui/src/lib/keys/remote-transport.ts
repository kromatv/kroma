import type { Direction } from '@kromatv/spatial-nav';
import type { RemoteKey } from '#ui/lib/keys/remote-keys';
import type { PerfSampler } from '../perf/perf';
import type { RemoteTransportOptions } from './remote-transport-types';

const HELD_OK_MS = 2000;

type Transport = 'events' | 'host';
export function createRemoteTransport({ enabled }: RemoteTransportOptions) {
  const handlers = new Set<(direction: Direction) => void>();
  const typists = new Set<(key: string) => void>();
  const remoteKeys = new Set<(key: RemoteKey) => void>();
  let owner: Transport | null = null;
  let okDownAt: number | null = null;
  return {
    enabled,
    typists,
    remoteKeys,
    /** Whether this OK key-down is the auto-repeat of one still held. Android
     *  repeats a held key as more key-downs that say nothing of being repeats,
     *  and sends them to whichever screen holds the focus by then, so the
     *  memory is the transport's. A hold whose key-up never came stops counting
     *  once the repeats have been silent for {@link HELD_OK_MS}. */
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
